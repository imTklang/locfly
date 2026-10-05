import { Link } from 'react-router-dom';
import { SiteFooter } from '../components/SiteFooter';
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
    <div className="flex min-h-screen flex-col">
      <SiteNav />
      <main className="mx-auto w-full max-w-[720px] flex-1 px-5 py-12 sm:px-8 sm:py-16">
        <p className="eyebrow mb-2">Projeto de demonstração · texto ilustrativo</p>
        <h1 className="mb-12 text-4xl font-bold sm:text-5xl">{title}</h1>
        <div className="space-y-10">
          {sections.map(([heading, body]) => (
            <section key={heading}>
              <h2 className="mb-2 text-xl font-bold">{heading}</h2>
              <p className="leading-relaxed text-ink-2">{body}</p>
            </section>
          ))}
        </div>
        <p className="mt-14 text-sm">
          <Link to="/" className="font-semibold underline decoration-signal decoration-2 underline-offset-4">Voltar ao início</Link>
        </p>
      </main>
      <SiteFooter />
    </div>
  );
}
