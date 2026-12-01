import type { Metadata } from 'next';
import LegalPage, { H2, P, UL } from '../../components/LegalPage';

export const metadata: Metadata = {
  title: 'Terms of Service',
  description: 'The rules for using the MaheHub app and the smartdns.mahehub.com website.',
  alternates: { canonical: '/terms/' },
};

export default function Page() {
  return (
    <LegalPage title="Terms of Service" updated="1 December 2026">
      <P>These terms apply when you use the MaheHub app and the website smartdns.mahehub.com. By using them you agree to these terms.</P>

      <H2>The service</H2>
      <P>MaheHub provides Smart DNS and VPN access for people abroad, sold to customers directly or through resellers. Each account works on the number of phones shown in your plan.</P>

      <H2>Your account</H2>
      <UL>
        <li>Keep your customer ID, login link and any WireGuard configuration private. Do not share or resell them.</li>
        <li>You are responsible for what is done with your account.</li>
        <li>We may suspend or block an account that is shared, abused, or used for anything illegal.</li>
      </UL>

      <H2>Acceptable use</H2>
      <P>Do not use the service to break the law, attack other networks, send spam or harm other people. Use it only for lawful purposes in the country where you are.</P>

      <H2>Payments and renewal</H2>
      <P>Plans are paid in advance by mobile wallet or other methods shown to you. An account works until its expiry date. After that it must be renewed to keep working.</P>

      <H2>Resellers and API partners</H2>
      <P>Resellers and API partners must follow these terms for the customers they create. We can disable a reseller account or an API key at any time if the service is misused.</P>

      <H2>Availability</H2>
      <P>We work to keep the service running but we cannot promise it will always be available or work in every country, network or app.</P>

      <H2>Changes and contact</H2>
      <P>We may update these terms. The date at the top shows the latest version. For any question contact support on WhatsApp or by email from the More tab of the app.</P>
    </LegalPage>
  );
}
