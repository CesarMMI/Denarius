# Dinheiro

O valor de uma movimentação: positivo quando o dinheiro entra, negativo quando sai. É um value object: não tem identidade nem muda. Código: `Denarius.Domain/Shared/Money.cs`.

## Regras

- Diferente de zero. Um saldo ou um total, que podem ser zero, são números decimais comuns, e não este objeto.
- No máximo 2 casas decimais. As casas a mais são recusadas, e não arredondadas em silêncio, porque a coluna guarda só duas.
- Módulo até 9.999.999.999.999,99 (`MaxAbsolute`).
- Dois valores com a mesma quantia são iguais (`Equals` e `==`), como 10,1 e 10,10.
- Fora das regras é recusado: o construtor lança `DomainException`, e o `TryCreate` devolve o motivo.
