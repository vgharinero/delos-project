'use client';

import React from 'react';

export function GlassCard({
  children,
  className = '',
  as: Tag = 'article',
}: {
  children: React.ReactNode;
  className?: string;
  as?: 'article' | 'section' | 'div';
}) {
  function handleMouseMove(e: React.MouseEvent<HTMLElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty('--mx', `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty('--my', `${e.clientY - rect.top}px`);
  }

  return (
    <Tag
      onMouseMove={handleMouseMove}
      className={`glass-card overflow-hidden ${className}`}
    >
      <div className="glass-spotlight" aria-hidden="true" />
      <div className="relative z-10 h-full flex flex-col justify-between">
        {children}
      </div>
    </Tag>
  );
}
