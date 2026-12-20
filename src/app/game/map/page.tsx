import React, { Suspense } from 'react';
import { WorldMapCockpit } from '@/components/WorldMapCockpit';

export default function MapPage() {
  return (
    <Suspense fallback={null}>
      <WorldMapCockpit />
    </Suspense>
  );
}
