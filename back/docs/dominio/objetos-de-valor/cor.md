# Cor

Uma cor em hexadecimal. É um value object: não tem identidade nem muda; trocar a cor é substituir o objeto. Código: `Denarius.Domain/Shared/Color.cs`.

## Regras

- Aceita `#RGB` ou `#RRGGBB`, com ou sem `#`, em maiúsculas ou minúsculas. Os espaços das pontas são ignorados.
- É guardada como `#RRGGBB` em maiúsculas (`HexCode`): `abc` vira `#AABBCC`.
- Duas cores com o mesmo código são iguais (`Equals` e `==`), como as criadas com `#fff` e `#FFFFFF`.
- Vazia ou fora do formato é recusada (`DomainException`).
