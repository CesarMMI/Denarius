# Descrição

O que foi uma transação, nas palavras de quem a registrou ou do extrato de onde ela veio. É um value object: não tem identidade nem muda; corrigir a descrição é substituir o objeto. Código: `Denarius.Domain/Shared/Description.cs`.

## Regras

- Obrigatória: ausente, vazia ou só com espaços é recusada.
- É guardada sem os espaços das pontas (`Value`), inclusive os espaços Unicode, como o não separável.
- No máximo 255 caracteres (`MaxLength`), contados depois de tirar esses espaços.
- Não pode ter o caractere nulo (U+0000), que não é texto e não pode ser guardado.
- Duas descrições com o mesmo texto são iguais (`Equals` e `==`). Maiúsculas e acentos contam.
- Fora das regras é recusada: o construtor lança `DomainException`, e o `TryCreate` devolve o motivo.
