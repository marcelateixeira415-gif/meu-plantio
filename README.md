# Meu Plantio — Etapa 2

Aplicativo Android-first, com interface React/Vite, Capacitor e armazenamento local no aparelho. Toda a interface do aplicativo é em português brasileiro.

## O que já existe
- Tela inicial com resumo dos plantios.
- Cadastro de planta, variedade e data.
- Lista e busca de plantios.
- Registro simples de rega.
- Exclusão de plantio.
- Persistência local via `localStorage`.
- Navegação inicial: Início, Plantios, Cuidados e Calendário.
- Configuração inicial do Capacitor.
- Fontes do sistema para a interface funcionar sem depender de conexão com a internet.

## Compilação Android na nuvem
O arquivo `.github/workflows/android-debug.yml` prepara uma compilação de teste (APK) usando GitHub Actions. Depois de executar o workflow, o APK ficará disponível na área **Actions > execução concluída > Artifacts** por 7 dias.

Este fluxo gera um APK de teste, não um AAB assinado para publicação na Google Play. A assinatura de produção será configurada em uma etapa posterior, com cuidado para proteger a chave privada.

## Observações
- Não há banco de dados remoto, login ou servidor de aplicação.
- Os dados ficam no dispositivo e não sincronizam entre aparelhos.
- A área Premium é apenas um espaço visual nesta etapa; cobrança e validação Google Play serão implementadas depois.
- O projeto ainda precisa ser compilado e testado em um aparelho Android.