import type { Metadata } from 'next';
import LegalPage, { H2, P, UL } from '../../components/LegalPage';

export const metadata: Metadata = {
  title: 'Refund Policy',
  description: 'How refunds work for MaheHub plans and credits.',
  alternates: { canonical: '/refund/' },
};

export default function Page() {
  return (
    <LegalPage title="Refund Policy" updated="1 December 2026">
      <P>This page explains how refunds work for MaheHub plans and reseller credits.</P>

      <H2>Customer plans</H2>
      <UL>
        <li>If the service does not work for you, contact support first. We will try to fix it.</li>
        <li>If we cannot make it work, you can ask for a refund of the unused part of your plan.</li>
        <li>A plan that has been used for its full period is not refundable.</li>
      </UL>

      <H2>Reseller credits</H2>
      <P>Credits added to a reseller account are used to create and renew customers. Credits that have already been used are not refundable. Unused credits can be reviewed by support on request.</P>

      <H2>How to ask</H2>
      <P>Message support on WhatsApp or by email with your customer ID or reseller name and the reason. Refunds are returned to the same wallet or account you paid from.</P>
    </LegalPage>
  );
}
