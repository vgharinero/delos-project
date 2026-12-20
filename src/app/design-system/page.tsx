import type { Metadata } from 'next';
import { DesignSystemClient } from './DesignSystemClient';

export const metadata: Metadata = {
  title: 'Sistema de Diseño — Delos Project',
  description:
    'Laboratorio vivo de tokens, tipografía sin monospace, bordes arquitectónicos y componentes C+ de Delos Project.',
};

export default function DesignSystemPage() {
  return <DesignSystemClient />;
}
