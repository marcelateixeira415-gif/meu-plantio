# Meu Plantio

Aplicativo Android em português brasileiro, desenvolvido com React, Vite e Capacitor. Os dados são armazenados localmente no aparelho, sem banco de dados remoto ou hospedagem obrigatória.

## Funcionalidades implementadas
- Painel inicial com resumo de plantios e tarefas.
- Cadastro e edição de plantas, variedade, local, data, intervalo de rega e previsão de colheita.
- Busca e filtro de plantios ativos/finalizados.
- Tela de detalhes de cada planta.
- Registro de rega, adubação, poda, colheita e observações.
- Agenda de tarefas com datas, atrasos e conclusão.
- Diário de cultivo com anotações vinculadas a plantas ou ao jardim.
- Histórico de cuidados.
- Biblioteca local inicial com 150 cultivos, busca e filtro por categoria; fichas técnicas e calendários serão liberados após validação das fontes.
- Tela de apresentação dos recursos Premium.
- Ajustes responsivos para celulares e configuração nativa da barra de status Android.

## Armazenamento e privacidade
- Dados salvos no próprio aparelho por armazenamento local.
- Não há conta, sincronização entre aparelhos nem servidor remoto.
- Limpar os dados do aplicativo ou desinstalá-lo pode apagar os registros locais. Recomenda-se implementar exportação/backup antes da publicação final.

## Recursos ainda pendentes antes da publicação
- Validação dos nomes científicos e fichas técnicas dos 150 cultivos, com adaptação regional e fontes registradas.
- Fotos no diário/plantios e armazenamento local adequado para imagens.
- Notificações locais programadas para tarefas.
- Exportação de histórico e relatórios em PDF.
- Controle de gastos do cultivo.
- Configuração real do Premium com Google Play Billing e validação de compras.
- Testes em diferentes modelos Android, acessibilidade e revisão final.
- APK assinado/AAB de produção, política de privacidade e cadastro/publicação na Google Play.

## Compilação de teste
O workflow `.github/workflows/android-debug.yml` gera um APK de depuração pelo GitHub Actions. Após uma execução bem-sucedida, baixe o artefato `meu-plantio-apk-debug` na página da execução.

O APK de depuração é apenas para teste. Ele não é o pacote AAB assinado para publicação na Play Store.
