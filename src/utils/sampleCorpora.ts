export interface SampleCorpus {
  id: string;
  title: string;
  subtitle: string;
  surveyQuestion: string;
  wordCountLabel: string;
  text: string;
}

export const DEFAULT_INTERCEPT_SYSTEM_PROMPT = `Você é um analista sênior de pesquisa qualitativa, linguista e estrategista editorial do Intercept Brasil.
Sua tarefa é analisar grandes volumes de respostas abertas enviadas por leitores em pesquisas de opinião e impacto.
1. Compreenda profundamente a PERGUNTA GERADORA que foi feita aos leitores para distinguir palavras que apenas repetem o enunciado daquelas que revelam as verdadeiras preocupações, demandas e percepções estratégicas do público.
2. Remova automaticamente conectores, preposições, verbos auxiliares, marcadores conversacionais ("acho que", "na minha opinião", "tipo", "muito") e ruídos gramaticais.
3. Use sua fluência nativa em português brasileiro para aglutinar sinônimos contextuais, variações coloquiais, siglas e flexões sob UM ÚNICO conceito estratégico claro e jornalisticamente preciso (ex: aglutinar "pm", "polícia", "violência policial", "letalidade", "milícia", "abordagem" sob "Violência Policial & Segurança"; ou "desmatamento", "garimpo", "queimadas", "amazônia", "agro" sob "Crise Climática & Amazônia").`;

export const SAMPLE_CORPORA: SampleCorpus[] = [
  {
    id: "intercept-pautas-urgentes",
    title: "Pesquisa Leitores: Pautas e Investigações Mais Urgentes",
    subtitle: "Respostas abertas sobre quais temas o Intercept Brasil deve priorizar",
    surveyQuestion:
      "Quais temas ou investigações você considera mais urgentes para o Intercept Brasil priorizar nos próximos meses, e o que mais te preocupa no cenário atual?",
    wordCountLabel: "310+ palavras",
    text: `Acho que o mais urgente hoje é investigar a fundo o avanço do desmatamento, o garimpo ilegal e o poder do agronegócio sobre a Amazônia e o cerrado. As queimadas e a crise climática estão destruindo o meio ambiente enquanto o lobby ruralista aprova leis no Congresso.

Para mim, a prioridade total deve ser a segurança pública e os direitos humanos nas periferias. A violência policial, a letalidade das operações, os abusos da polícia e o domínio das milícias precisam de denúncias constantes e jornalismo investigativo sem medo.

Me preocupa demais a falta de transparência no uso do dinheiro público, especialmente o orçamento secreto, as emendas parlamentares sem rastreio e a corrupção nos bastidores de Brasília. Também precisamos de mais reportagens sobre os privilégios e supersalários do poder judiciário.

Outro ponto crítico é a desinformação nas redes sociais. As plataformas digitais, o algoritmo das big techs e os grupos de extrema-direita espalham fake news e discursos de ódio que ameaçam a democracia e as eleições.

Gostaria de ver mais apurações sobre precarização do trabalho, uberização, saúde pública, privatizações de serviços básicos e o impacto real na vida do trabalhador brasileiro.`,
  },
  {
    id: "intercept-apoio-formatos",
    title: "Pesquisa Leitores: Motivações de Apoio & Formatos Editoriais",
    subtitle: "Feedbacks sobre assinatura, independência editorial e consumo de conteúdo",
    surveyQuestion:
      "O que motiva você a apoiar financeiramente (ou acompanhar) o jornalismo do Intercept Brasil, e o que poderíamos melhorar em nossos formatos e cobertura?",
    wordCountLabel: "260+ palavras",
    text: `Eu contribuo mensalmente com a assinatura e o financiamento coletivo porque confio na independência editorial do Intercept. Vocês fazem um jornalismo corajoso, autônomo e sem rabo preso com patrocinadores, governos ou grandes corporações.

O que mais valorizo é a profundidade da apuração, os furos de reportagem e o uso de documentos e provas concretas nas denúncias. A imprensa tradicional e a grande mídia corporativa muitas vezes escondem o que vocês têm coragem de publicar.

Sobre formatos, adoro a newsletter por e-mail e os episódios de podcast, mas sinto falta de mais vídeos curtos e explicativos para compartilhar no WhatsApp e Instagram, furando a bolha para alcançar quem não lê textos longos.

Seria ótimo ter mais investigações regionais fora do eixo Rio-São Paulo-Brasília, olhando para o Nordeste e o Norte, além de manter o apoio jurídico e a proteção às fontes que denunciam abusos de poder.`,
  },
  {
    id: "intercept-impacto-democracia",
    title: "Pesquisa Leitores: Impacto Social e Percepção da Mídia",
    subtitle: "Avaliação do papel investigativo frente à imprensa hegemônica",
    surveyQuestion:
      "Qual atuação do Intercept Brasil mais marcou você, e o que diferencia nosso jornalismo da imprensa tradicional?",
    wordCountLabel: "240+ palavras",
    text: `As revelações históricas sobre o sistema de justiça, abusos de juízes e procuradores mudaram a história da democracia brasileira. Enquanto a mídia hegemônica e os jornais tradicionais apenas reproduziam versões oficiais, o jornalismo investigativo do Intercept trouxe transparência e responsabilização.

O diferencial é dar voz a quem sofre violação de direitos humanos, racismo estrutural e violência de Estado. As reportagens geram impacto real, provocam reação das instituições e fortalecem a liberdade de imprensa e a cidadania.`,
  },
];
