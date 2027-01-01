import type { Metadata } from "next";
import { COMPANY } from "@/content/legal/types";

export const metadata: Metadata = {
  title: "Privacidade · Tina e os Dinos | MYRYRA",
  description: "Como o jogo infantil Tina e os Dinos cuida da privacidade das crianças e das famílias.",
  alternates: { canonical: "https://www.myryra.com/tina/privacidade" },
};

type Section = { title: string; text?: string[]; items?: string[] };

const SECTIONS: Section[] = [
  {
    title: "O que fica guardado no aparelho",
    text: ["Para o jogo continuar de onde parou e ajustar a dificuldade, ele guarda no próprio aparelho:"],
    items: [
      "o apelido inventado de cada perfil. Pedimos que não seja usado o nome completo, a escola ou o telefone;",
      "estrelas, letras, palavras, frases e livrinhos concluídos, coleção, roupas e decoração;",
      "a lista de palavras que a criança vai rever, enquanto o ajuste automático estiver ligado;",
      "preferências de som, tempo de uso diário e faixa etária, se um adulto escolher informar;",
      "respostas e fases dos últimos sete dias, somente se um adulto ligar o relatório semanal.",
    ],
  },
  { title: "Nada é enviado para nós", text: ["Este aplicativo não pede acesso à internet e não envia essas informações para a MYRYRA nem para outras empresas. Não temos como ver o que a criança joga."] },
  {
    title: "O que não fazemos",
    items: ["Não mostramos anúncios.", "Não vendemos nada dentro do aplicativo.", "Não pedimos cadastro, e-mail, localização, câmera, microfone ou contatos.", "Não usamos ferramentas de análise nem rastreamos a criança.", "Não há conversa com outras pessoas."],
  },
  { title: "Área dos pais", text: ["Para abrir a área dos pais, o aplicativo pede ao sistema que confirme o bloqueio do aparelho. Ele recebe apenas a resposta “confirmado” ou “não confirmado”. Não recebe senha, digital ou imagem do rosto."] },
  { title: "Cópia do progresso e impressão", text: ["Um adulto pode salvar uma cópia do progresso em um arquivo protegido por uma senha que ele cria. A cópia não inclui apelidos nem o histórico de respostas. O arquivo vai para o lugar que o adulto escolher, e nós não temos acesso a ele nem à senha.", "Ao imprimir um certificado, o sistema do aparelho cuida do envio para a impressora ou do arquivo PDF."] },
  { title: "Como apagar os dados", text: ["Abra Área dos pais e depois Privacidade e dados. Ali é possível apagar o histórico semanal, um perfil ou tudo. Desinstalar o aplicativo também apaga os dados dele no aparelho. Cópias salvas em outros lugares precisam ser apagadas lá."] },
  { title: "Direitos da família e contato", text: [`A ${COMPANY.legalName}, CNPJ ${COMPANY.cnpj}, é a responsável pelo aplicativo. Pais e responsáveis podem tirar dúvidas ou exercer os direitos previstos na Lei Geral de Proteção de Dados (Lei nº 13.709/2018) pelo e-mail ${COMPANY.email}. Como os dados ficam só no aparelho, vamos orientar você a consultá-los ou apagá-los por lá.`] },
  { title: "Mudanças nesta política", text: ["Se uma versão futura usar internet ou coletar dados, esta página será atualizada antes, e pediremos a autorização do responsável quando a lei exigir."] },
];

export default function TinaPrivacyPage() {
  return (
    <main style={{ background: "#fbf6e6", color: "#173c3b", minHeight: "100vh" }}>
      <div style={{ maxWidth: 720, margin: "0 auto", padding: "40px 20px 64px", fontSize: 17, lineHeight: 1.65 }}>
        <p style={{ fontWeight: 700, color: "#07795a" }}>Tina e os Dinos</p>
        <h1 style={{ fontSize: 34, lineHeight: 1.15, fontWeight: 800, margin: "4px 0 8px" }}>Política de Privacidade</h1>
        <p style={{ fontSize: 15 }}>Versão 2027-01 · Aplicativo para Android e iPhone</p>
        <section aria-label="Resumo" style={{ background: "#d3ecd8", borderRadius: 20, padding: 20, margin: "24px 0" }}>
          <strong>Em resumo:</strong> o jogo funciona sem internet, não pede cadastro, não mostra anúncios e não envia dados da criança ou da família para ninguém.
        </section>
        {SECTIONS.map(section => (
          <section key={section.title} style={{ marginTop: 32 }}>
            <h2 style={{ fontSize: 22, lineHeight: 1.25, fontWeight: 700 }}>{section.title}</h2>
            {section.text?.map(text => <p key={text} style={{ marginTop: 10 }}>{text}</p>)}
            {section.items && <ul style={{ marginTop: 10, paddingLeft: 22, listStyle: "disc" }}>{section.items.map(item => <li key={item} style={{ marginTop: 6 }}>{item}</li>)}</ul>}
          </section>
        ))}
        <footer style={{ borderTop: "1px solid #c9d8c9", marginTop: 40, paddingTop: 20, fontSize: 15 }}>
          {COMPANY.legalName} · CNPJ {COMPANY.cnpj}<br />
          <a href={`mailto:${COMPANY.email}`} style={{ color: "#07795a", textDecoration: "underline" }}>{COMPANY.email}</a>
        </footer>
      </div>
    </main>
  );
}
