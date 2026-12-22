'use client';

import { Moon, Sun } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useTheme } from '@/contexts/ThemeContext';

export function ThemeToggle() {
  const { theme, toggleTheme } = useTheme();
  const Icon = theme === 'light' ? Moon : Sun;

  return (
    <Button
      variant="ghost"
      size="icon"
      onClick={toggleTheme}
      className="touch-manipulation shrink-0 hover:bg-primary/10"
      aria-label={theme === 'light' ? '다크모드로 전환' : '라이트모드로 전환'}
    >
      <Icon className="h-4 w-4 text-foreground" />
    </Button>
  );
}
