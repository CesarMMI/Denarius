# Nome

O nome que o usuário dá a um cadastro dele, para reconhecê-lo. É um value object: não tem identidade nem muda; renomear é substituir o objeto. Código: `Denarius.Domain/Shared/Name.cs`.

## Regras

- Obrigatório: vazio ou só com espaços é recusado.
- É guardado sem os espaços das pontas (`Value`).
- No máximo 100 caracteres (`MaxLength`), contados depois de tirar esses espaços.
- Não pode ter o caractere nulo (U+0000), que não é texto e não pode ser guardado.
- Dois nomes com o mesmo texto são iguais (`Equals` e `==`). Maiúsculas e acentos contam: `Casa` e `casa` são diferentes.
- Fora das regras é recusado (`DomainException`).
