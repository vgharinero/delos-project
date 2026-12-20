import React, { Suspense } from 'react';
import { ForumCockpit } from '@/components/ForumCockpit';

export default function ForumPage() {
  return (
    <Suspense fallback={null}>
      <ForumCockpit />
    </Suspense>
  );
}
