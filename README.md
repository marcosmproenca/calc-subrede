# calc-subrede

Aplicação web estática para cálculo de sub-redes IPv4 / CIDR e acompanhamento de checklists de manutenção de redes e servidores. Tudo roda localmente no navegador, sem backend nem bibliotecas externas.

Demo: https://marcosmproenca.github.io/calc-subrede/

## O que faz

### Calculadora IPv4 / CIDR
- Aceita notação CIDR direta (`192.168.10.14/24`) ou IP separado do prefixo (`/0` a `/32`).
- Usa aritmética de 32 bits sem sinal (`>>> 0`), com tratamento explícito para `/0`, `/31` (RFC 3021) e `/32`.
- Exibe rede, broadcast, máscara decimal, máscara curinga, faixa de hosts úteis, total de endereços, hosts utilizáveis e classificação por escopo (RFC 1918, loopback, link-local, CGNAT RFC 6598, documentação RFC 5737, multicast, reservada ou pública).
- Mostra representação binária alinhada separando bits de rede e bits de host.
- Inclui divisor de sub-redes com limite de exibição de 64 linhas por vez para evitar travamento em divisões extensas.
- Permite copiar o resumo em texto simples.

### Checklist de Manutenção
- Organiza verificações em pré-manutenção, execução e pós-manutenção.
- Salva título, host/equipamento, data, janela, responsável, observações e marcações no `localStorage`.
- Permite adicionar novos itens, remover itens existentes e restaurar a lista padrão.
- Exporta relatório em Markdown (cópia para a área de transferência ou download `.md`) e possui folha de estilo para impressão e PDF.

## Exemplos práticos

- `192.168.10.14/24` — rede `192.168.10.0`, broadcast `192.168.10.255`, 254 hosts úteis (RFC 1918). Divisão em `/26` gera 4 sub-redes de 62 hosts úteis.
- `172.16.4.1/31` — enlace ponto a ponto conforme RFC 3021, com 2 endereços utilizáveis (`172.16.4.0` e `172.16.4.1`).
- `100.64.10.1/32` — rota de host único dentro do bloco CGNAT (RFC 6598).
- `0.0.0.0/0` — todo o espaço IPv4 (4.294.967.296 endereços).

## Uso local

Abra o arquivo `index.html` diretamente em qualquer navegador moderno ou sirva a pasta com um servidor HTTP estático simples.

## Limitações

- Suporta apenas endereçamento IPv4 (não calcula IPv6).
- O divisor de sub-redes renderiza no máximo as primeiras 64 sub-redes na tabela.
- Os dados do checklist ficam restritos ao navegador e origem atuais (`localStorage`); limpar os dados do navegador remove as marcações salvas.
- Não faz consultas de rede (DNS, WHOIS, ping ou validação de equipamentos).

## Licença

[MIT](LICENSE)
