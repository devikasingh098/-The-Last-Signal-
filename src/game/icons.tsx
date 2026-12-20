import React from 'react';
import { ItemId } from './types';

export function ItemIcon({ id, className = 'w-6 h-6' }: { id: ItemId | 'signal'; className?: string }) {
  switch (id) {
    case 'backpack':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none">
          <path d="M11 8V6a5 5 0 0 1 10 0v2" stroke="#2f4338" strokeWidth="2.2" strokeLinecap="round" />
          <rect x="6" y="8" width="20" height="19" rx="6" fill="#ee7b54" stroke="#2f4338" strokeWidth="2.2" />
          <path d="M6 15h20" stroke="#2f4338" strokeWidth="2" />
          <rect x="10" y="18" width="12" height="6" rx="2" fill="#f6c959" stroke="#2f4338" strokeWidth="1.8" />
          <circle cx="16" cy="14" r="1.8" fill="#fbf5e6" stroke="#2f4338" strokeWidth="1.6" />
        </svg>
      );
    case 'water':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none">
          <rect x="12" y="4" width="8" height="4" rx="1.5" fill="#ee7b54" stroke="#2f4338" strokeWidth="2" />
          <rect x="9" y="8" width="14" height="19" rx="5" fill="#79c2e8" stroke="#2f4338" strokeWidth="2.2" />
          <path d="M10 17c3-2 9 2 12 0v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4v-5Z" fill="#2ea7b8" />
          <path d="M13 12v4" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'radio':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none">
          <path d="M10 11L21 4" stroke="#2f4338" strokeWidth="2.2" strokeLinecap="round" />
          <rect x="5" y="11" width="22" height="16" rx="3.5" fill="#f2e6c9" stroke="#2f4338" strokeWidth="2.2" />
          <rect x="8.5" y="14.5" width="9" height="9" rx="1.5" fill="#7fd1ae" stroke="#2f4338" strokeWidth="1.8" />
          <circle cx="22" cy="17.5" r="2.2" fill="#ee7b54" stroke="#2f4338" strokeWidth="1.6" />
          <circle cx="22" cy="22.8" r="1.4" fill="#2f4338" />
        </svg>
      );
    case 'wood':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none">
          <path d="M5 20l18-10a3 3 0 0 1 3 5L8 25a3 3 0 0 1-3-5Z" fill="#a87043" stroke="#2f4338" strokeWidth="2.2" />
          <ellipse cx="7" cy="22.5" rx="2.6" ry="3.2" transform="rotate(-25 7 22.5)" fill="#e3be8d" stroke="#2f4338" strokeWidth="1.8" />
          <path d="M13 17l5-2.8" stroke="#e3be8d" strokeWidth="1.5" strokeLinecap="round" />
        </svg>
      );
    case 'berries':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none">
          <path d="M16 11c-2-5-8-5-9-1 4 0 7 1 9 4 2-3 5-4 9-4-1-4-7-4-9 1Z" fill="#5ca367" stroke="#2f4338" strokeWidth="1.8" />
          <circle cx="11.5" cy="19.5" r="5" fill="#ee7b54" stroke="#2f4338" strokeWidth="2" />
          <circle cx="20.5" cy="19.5" r="5" fill="#e05c47" stroke="#2f4338" strokeWidth="2" />
          <circle cx="16" cy="16" r="4.8" fill="#f0825b" stroke="#2f4338" strokeWidth="2" />
          <circle cx="14.5" cy="14.5" r="1.2" fill="#fff5e6" />
        </svg>
      );
    case 'brass_key':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none">
          <circle cx="10.5" cy="16" r="5.5" fill="#f6c959" stroke="#2f4338" strokeWidth="2.2" />
          <circle cx="10.5" cy="16" r="2" fill="#fbf5e6" stroke="#2f4338" strokeWidth="1.6" />
          <path d="M16 16h11v4h-3v-2h-2.5v3h-3v-5" fill="#f6c959" stroke="#2f4338" strokeWidth="2" strokeLinejoin="round" />
        </svg>
      );
    case 'battery':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none">
          <rect x="13" y="4" width="6" height="3" rx="1" fill="#f6c959" stroke="#2f4338" strokeWidth="1.8" />
          <rect x="8" y="7" width="16" height="20" rx="3" fill="#5ca367" stroke="#2f4338" strokeWidth="2.2" />
          <path d="M17.5 11L12 18h4l-1.5 5 5.5-7h-4l1.5-5Z" fill="#f6c959" stroke="#2f4338" strokeWidth="1.5" strokeLinejoin="round" />
        </svg>
      );
    case 'whistle':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none">
          <path d="M5 17c0-4 3-7 8-7h12a2 2 0 0 1 2 2v3a5 5 0 0 1-5 5h-3a7 7 0 0 1-14-3Z" fill="#79c2e8" stroke="#2f4338" strokeWidth="2.2" />
          <circle cx="12" cy="17" r="2.6" fill="#2ea7b8" stroke="#2f4338" strokeWidth="1.6" />
          <path d="M21 10v3" stroke="#2f4338" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    case 'copper_coil':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none">
          <rect x="6" y="10" width="20" height="12" rx="6" fill="#e68a5c" stroke="#2f4338" strokeWidth="2.2" />
          <path d="M11 10v12M16 10v12M21 10v12" stroke="#f6c959" strokeWidth="2.2" strokeLinecap="round" />
          <path d="M6 16H3M29 16h-3" stroke="#2f4338" strokeWidth="2.2" strokeLinecap="round" />
        </svg>
      );
    case 'tuning_dial':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none">
          <circle cx="16" cy="16" r="10.5" fill="#f6c959" stroke="#2f4338" strokeWidth="2.2" />
          <circle cx="16" cy="16" r="6.8" fill="#fbf5e6" stroke="#2f4338" strokeWidth="1.8" />
          <path d="M16 16l4-5" stroke="#ee7b54" strokeWidth="2.4" strokeLinecap="round" />
          <circle cx="16" cy="16" r="1.8" fill="#2f4338" />
        </svg>
      );
    case 'photo_cabin':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none">
          <rect x="5" y="5" width="22" height="22" rx="2.5" fill="#fbf5e6" stroke="#2f4338" strokeWidth="2.2" />
          <rect x="8" y="8" width="16" height="12" fill="#79c2e8" stroke="#2f4338" strokeWidth="1.4" />
          <path d="M8 18l4-4 3 3 4-5 5 6v2H8v-2Z" fill="#5ca367" />
          <circle cx="20" cy="11.5" r="1.8" fill="#f6c959" />
        </svg>
      );
    case 'tower_badge':
    case 'signal':
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none">
          <path d="M16 13l-6 15h12l-6-15Z" fill="#ee7b54" stroke="#2f4338" strokeWidth="2" strokeLinejoin="round" />
          <circle cx="16" cy="12" r="2.6" fill="#f6c959" stroke="#2f4338" strokeWidth="1.8" />
          <path d="M10.5 11.5a6.5 6.5 0 0 1 0-6M21.5 5.5a6.5 6.5 0 0 1 0 6" stroke="#2ea7b8" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
    default:
      return (
        <svg viewBox="0 0 32 32" className={className} fill="none">
          <rect x="7" y="4" width="18" height="24" rx="2.5" fill="#fbf5e6" stroke="#2f4338" strokeWidth="2.2" />
          <path d="M11 11h10M11 16h10M11 21h6" stroke="#2f6f4e" strokeWidth="2" strokeLinecap="round" />
        </svg>
      );
  }
}
