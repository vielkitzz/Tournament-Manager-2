# Sistema visual do Tournament Manager 2

## Páginas
- Usar `PageContainer`: `padrao` para listas e dashboard, `estreita` para formulários e `larga` para tabelas e chaveamentos.
- Usar `PageHeader` para título e descrição. Voltar e ações podem ser fornecidos ao mesmo cabeçalho; grupos existentes podem continuar adjacentes.
- Manter títulos em português, sem caixa alta forçada, e fontes em `--font-sans` e `--font-heading`.

## Superfícies
- Página: `surface-page`, transparente sobre o fundo da skin.
- Cartão: `Card` ou `surface-card` em estruturas animadas/especiais. A opacidade altera somente o fundo, nunca texto, escudos ou controles.
- Item interno: `surface-item`, sem acumular sombras de cartão.
- Painéis flutuantes: `surface-popover`, incluindo diálogos, gavetas, seletores e menus. Usar os componentes compartilhados.
- Não usar `bg-secondary/NN` ou `bg-muted/NN` como cartões.

## Controles e efeitos
- Usar `Button`, `Input`, `Tabs`, `Dialog` e os menus de `ui`. `MotionButton` preserva animações; variante/tamanho `plain` preserva controles compactos existentes.
- Ler efeitos via `--surface-*`; não gerar seletores de classes utilitárias com `!important` no motor de skins.
- Gradientes de botão, cartão e menu são independentes; todo efeito é redefinido ao trocar de skin.
- Arredondamentos, incluindo xl/2xl/3xl, derivam de `--radius`; `rounded-full` permanece circular.
- Cores semânticas: resultados, notas, cartões e zonas usam tokens próprios. Cores de clubes e zonas personalizadas pelo usuário não são substituídas.
- O modo foto pode tornar superfícies opacas para legibilidade; suas regras de captura são independentes dos efeitos da interface.

## Compatibilidade
- Preservar `tm2-skin-custom`, `tm2-skin-active`, backup IndexedDB, fontes, imagens, logo e importação/exportação existentes.
- Esta padronização não altera banco, permissões, store, simulação ou estatísticas.