import React, { Suspense } from 'react';
import { MilitaryCockpit } from '@/components/MilitaryCockpit';

export default function MilitaryPage() {
  return (
    <Suspense fallback={null}>
      <MilitaryCockpit />
    </Suspense>
  );
}
