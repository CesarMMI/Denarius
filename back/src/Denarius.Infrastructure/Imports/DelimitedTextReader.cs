using System.Buffers;
using System.Text;
using System.Text.Unicode;
using Denarius.Application.Imports.Preview;
using Denarius.Application.Shared;
using Denarius.Domain.Imports;

namespace Denarius.Infrastructure.Imports;

/// <summary>
/// Reads a delimited text file only in memory. It uses no API that throws with the text or the bytes of the input
/// (such as a strict <see cref="UTF8Encoding"/>), and the messages it raises have, at most, a line number.
/// </summary>
public sealed class DelimitedTextReader : IDelimitedTextReader
{
    private static readonly byte[] Utf8Bom = [0xEF, 0xBB, 0xBF];

    public IEnumerable<ImportRecord> Read(ReadOnlyMemory<byte> content, DelimitedTextReading reading)
    {
        ArgumentNullException.ThrowIfNull(reading);

        var (text, length) = Decode(content.Span);
        var scanner = new RecordScanner(text, length, reading);
        scanner.SkipLines(reading.SkippedLines);

        return Enumerate(scanner);
    }

    private static IEnumerable<ImportRecord> Enumerate(RecordScanner scanner)
    {
        while (scanner.TryRead(out var record))
            yield return record;
    }

    // Decoding and legibility

    private static (char[] Text, int Length) Decode(ReadOnlySpan<byte> bytes)
    {
        var hasBom = bytes.StartsWith(Utf8Bom);
        var body = hasBom ? bytes[Utf8Bom.Length..] : bytes;
        var text = new char[body.Length];

        var status = Utf8.ToUtf16(body, text, out _, out var written, replaceInvalidSequences: false, isFinalBlock: true);

        if (status == OperationStatus.Done)
            return (text, CheckLegible(text, written, invalidAfter: false));

        if (hasBom)
        {
            // Only UTF-8 is accepted with a BOM: what was decoded is checked, and then the invalid sequence is the reason.
            CheckLegible(text, written, invalidAfter: true);
        }

        var undefinedAt = -1;
        for (var i = 0; i < body.Length; i++)
        {
            var c = Windows1252.Map(body[i]);
            if (c == Windows1252.Undefined && undefinedAt < 0)
                undefinedAt = i;
            text[i] = c;
        }

        return undefinedAt < 0
            ? (text, CheckLegible(text, body.Length, invalidAfter: false))
            : (text, CheckLegible(text, undefinedAt, invalidAfter: true));
    }

    /// <summary>
    /// Scans the first <paramref name="length"/> characters for control characters. A single U+001A at the end of the file is ignored.
    /// With <paramref name="invalidAfter"/>, what comes after them is not legible, and the line is where they end.
    /// </summary>
    private static int CheckLegible(char[] text, int length, bool invalidAfter)
    {
        if (!invalidAfter && length > 0 && text[length - 1] == '\u001A')
            length--;

        var line = 1;
        for (var i = 0; i < length; i++)
        {
            var c = text[i];

            if (c == '\n')
            {
                if (i == 0 || text[i - 1] != '\r')
                    line++;
            }
            else if (c == '\r')
            {
                line++;
            }
            else if (c != '\t' && (c < 0x20 || (c >= 0x7F && c <= 0x9F)))
            {
                throw NotLegible(line);
            }
        }

        if (invalidAfter)
            throw NotLegible(line);

        return length;
    }

    private static AppException NotLegible(int line) => new($"O arquivo não é um texto legível (linha {line}).");

    private static AppException UnclosedQuote(int line) => new($"O arquivo tem aspas sem fechamento na linha {line}.");

    // Records

    private struct Cell
    {
        public int Start;
        public int End;
        public int TrailStart;
        public int TrailEnd;
        public bool Quoted;
        public bool HasEscape;
        public bool HasUnpairedQuotes;
    }

    /// <summary>
    /// Walks the text record by record. A record is first located (cells as ranges, in a buffer reused for every record),
    /// and only a record that is not blank allocates its strings: blank lines cost nothing.
    /// </summary>
    private sealed class RecordScanner
    {
        private readonly char[] _text;
        private readonly int _length;
        private readonly char _separator0;
        private readonly char _separator1;
        private readonly bool _separatorHasTwoUnits;
        private readonly int _columnCount;
        private readonly Cell[] _cells;
        private int _position;
        private int _line = 1;

        public RecordScanner(char[] text, int length, DelimitedTextReading reading)
        {
            _text = text;
            _length = length;
            _separator0 = reading.Separator[0];
            _separatorHasTwoUnits = reading.Separator.Length == 2;
            _separator1 = _separatorHasTwoUnits ? reading.Separator[1] : '\0';
            _columnCount = reading.ColumnCount;
            _cells = new Cell[_columnCount];
        }

        /// <summary>Discards physical lines as text, with no reading of quotes or columns.</summary>
        public void SkipLines(int count)
        {
            for (var skipped = 0; skipped < count && _position < _length; skipped++)
            {
                while (_position < _length && _text[_position] is not ('\r' or '\n'))
                    _position++;

                ConsumeLineBreak();
            }
        }

        public bool TryRead(out ImportRecord record)
        {
            while (_position < _length)
            {
                var startLine = _line;
                var columns = 0;
                var anyFilled = false;
                var extra = false;
                var unpaired = false;
                int lastLine;

                while (true)
                {
                    var (cell, filled) = ScanCell();
                    unpaired |= cell.HasUnpairedQuotes;

                    if (columns < _columnCount)
                    {
                        _cells[columns] = cell;
                        anyFilled |= filled;
                    }
                    else
                    {
                        extra |= filled;
                    }

                    columns++;

                    if (_position < _length && IsSeparatorAt(_position))
                    {
                        _position += _separatorHasTwoUnits ? 2 : 1;
                        continue;
                    }

                    lastLine = _line;
                    ConsumeLineBreak();
                    break;
                }

                if (!anyFilled && !extra)
                    continue;

                var count = Math.Min(columns, _columnCount);
                var values = new string[count];
                for (var i = 0; i < count; i++)
                    values[i] = Materialize(in _cells[i]);

                record = new ImportRecord(startLine, values, extra, unpaired ? lastLine : null);
                return true;
            }

            record = null!;
            return false;
        }

        /// <summary>Locates the cell that starts at the position and leaves the position at the separator, the line break or the end.</summary>
        private (Cell Cell, bool Filled) ScanCell()
        {
            var cell = new Cell();

            if (_position < _length && _text[_position] == '"')
            {
                var openLine = _line;
                var i = _position + 1;
                cell.Quoted = true;
                cell.Start = i;

                while (true)
                {
                    if (i >= _length)
                        throw UnclosedQuote(openLine);

                    var c = _text[i];

                    if (c == '"')
                    {
                        if (i + 1 < _length && _text[i + 1] == '"')
                        {
                            cell.HasEscape = true;
                            i += 2;
                            continue;
                        }

                        break;
                    }

                    if (c == '\r')
                    {
                        _line++;
                        // CRLF is one line break.
                        if (i + 1 < _length && _text[i + 1] == '\n')
                            i++;
                    }
                    else if (c == '\n')
                    {
                        _line++;
                    }

                    i++;
                }

                cell.End = i;
                var filled = IsFilled(cell.Start, cell.End);
                i++;

                cell.TrailStart = i;
                while (i < _length && !IsSeparatorAt(i) && _text[i] is not ('\r' or '\n'))
                    i++;
                cell.TrailEnd = i;

                // A stray quote takes a line break or a separator into the cell and, almost always, stops at the quote that
                // opens another cell, with its text after it. Two of these signs tell it from a cell that is quoted on purpose.
                var breaksLine = _line > openLine;
                var hasTrail = IsFilled(cell.TrailStart, cell.TrailEnd);
                cell.HasUnpairedQuotes = (breaksLine && hasTrail) || ((breaksLine || hasTrail) && HasSeparator(cell.Start, cell.End));

                _position = i;
                return (cell, filled || hasTrail);
            }

            var start = _position;
            var end = start;
            while (end < _length && !IsSeparatorAt(end) && _text[end] is not ('\r' or '\n'))
                end++;

            cell.Start = start;
            cell.End = end;
            _position = end;
            return (cell, IsFilled(start, end));
        }

        private bool IsFilled(int start, int end)
            => _text.AsSpan(start, end - start).Trim(" \t").Length > 0;

        private bool HasSeparator(int start, int end)
        {
            var content = _text.AsSpan(start, end - start);
            return _separatorHasTwoUnits ? content.IndexOf([_separator0, _separator1]) >= 0 : content.Contains(_separator0);
        }

        private bool IsSeparatorAt(int index)
            => _text[index] == _separator0 && (!_separatorHasTwoUnits || (index + 1 < _length && _text[index + 1] == _separator1));

        /// <summary>Consumes CRLF, LF or CR (one line), or nothing at the end of the text.</summary>
        private void ConsumeLineBreak()
        {
            if (_position >= _length)
                return;

            if (_text[_position] == '\r')
            {
                _position++;
                if (_position < _length && _text[_position] == '\n')
                    _position++;
                _line++;
            }
            else if (_text[_position] == '\n')
            {
                _position++;
                _line++;
            }
        }

        private string Materialize(in Cell cell)
        {
            var content = _text.AsSpan(cell.Start, cell.End - cell.Start);

            if (!cell.Quoted)
                return content.IsEmpty ? string.Empty : new string(content);

            var trail = _text.AsSpan(cell.TrailStart, cell.TrailEnd - cell.TrailStart);

            if (!cell.HasEscape)
                return string.Concat(content, trail);

            var builder = new StringBuilder(content.Length + trail.Length);
            for (var i = 0; i < content.Length; i++)
            {
                builder.Append(content[i]);
                // A doubled quote is one quote.
                if (content[i] == '"')
                    i++;
            }

            return builder.Append(trail).ToString();
        }
    }
}
