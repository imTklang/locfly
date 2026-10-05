import { Link } from 'react-router-dom';
import { SiteNav } from '../components/SiteNav';
import { useTitle } from '../hooks/useTitle';

/** Páginas de Termos e Privacidade — texto honesto de projeto de demonstração. */
const CONTENT = {
  termos: {
    title: 'Termos de Uso',
    sections: [
      ['O que é o LocFly', 'O LocFly é um projeto de demonstração que compara preços de aluguel de carros da Localiza, Movida, Unidas e Foco. Ele não vende nem reserva carros: o botão "Reservar" leva ao site da própria locadora.'],
      ['Sobre os preços', 'Os valores são consultados nos sites das locadoras no momento da busca e podem mudar. Movida e Localiza têm a taxa de serviço de 15% somada à diária; o valor final da reserva é sempre o mostrado pela locadora.'],
      ['Sua conta', 'Você pode criar uma conta para salvar favoritos e receber alertas de preço, e pode excluí-la a qualquer momento no painel (Conta → Excluir conta).'],
      ['Sem garantias', 'Por ser uma demonstração, o serviço é oferecido como está, sem garantia de disponibilidade ou de exatidão dos preços.'],
    ],
  },
  privacidade: {
    title: 'Privacidade',
    sections: [
      ['Quais dados guardamos', 'Nome, e-mail e a senha (guardada apenas como hash, nunca em texto), além dos seus favoritos, alertas de preço e das buscas feitas (cidade, datas e as ofertas encontradas).'],
      ['Cookies', 'Usamos um único cookie, de sessão, para manter você conectado. Não usamos cookies de publicidade nem rastreadores de terceiros.'],
      ['E-mails', 'Enviamos e-mail somente para confirmar seu endereço, redefinir a senha e avisar dos alertas de preço que você criou.'],
      ['Exclusão', 'Ao excluir a conta no painel, apagamos seus dados pessoais, favoritos, alertas e sessões.'],
    ],
  },
} as const;

export default function Legal({ page }: { page: keyof typeof CONTENT }) {
  const { title, sections } = CONTENT[page];
  useTitle(title);
  return (
    <div className="min-h-screen bg-[#050505] text-[#FAFAFA]">
      <SiteNav />
      <main className="mx-auto max-w-3xl px-6 py-12">
        <h1 className="mb-2 text-3xl font-bold">{title}</h1>
        <p className="mb-10 text-sm text-white/70">Projeto de demonstração · texto ilustrativo</p>
        <div className="space-y-8">
          {sections.map(([heading, body]) => (
            <section key={heading}>
              <h2 className="mb-2 text-lg font-semibold">{heading}</h2>
              <p className="leading-relaxed text-white/80">{body}</p>
            </section>
          ))}
        </div>
        <p className="mt-12 text-sm text-white/70">
          <Link to="/" className="text-[#6db3ff] underline underline-offset-2 hover:text-white">Voltar ao início</Link>
        </p>
      </main>
    </div>
  );
}
