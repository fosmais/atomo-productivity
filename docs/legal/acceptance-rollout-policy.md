# Política de implantação do aceite obrigatório

Decisão do responsável: exigir aceite dos Termos de Uso e ciência do Aviso de Privacidade somente para novos cadastros a partir da ativação oficial em produção.

- Contas anteriores ao instante de ativação permanecem com acesso normal.
- Usar auth.users.created_at e instante de corte UTC persistido no servidor, nunca a data do primeiro login.
- Aplicar a regra também aos novos cadastros via OAuth.
- Não criar aceites retroativos nem presumir consentimento.
- Disponibilizar documentos e comunicar alterações relevantes aos usuários existentes, sem bloqueio retroativo por esta implantação.
- Testar contas anteriores, posteriores e exatamente no corte, OAuth, aceite incompleto e isolamento.
- Não ativar em PROD antes de validar os documentos e o fluxo autenticado em HML.
