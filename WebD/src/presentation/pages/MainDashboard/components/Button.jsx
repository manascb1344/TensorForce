import React from 'react';
import { Button as ShadcnButton } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useStateContext } from '../contexts/ContextProvider';

const sizeClassMap = {
  sm: 'text-sm px-3 py-2',
  md: 'text-base px-4 py-3',
  lg: 'text-lg px-5 py-3.5',
};

const widthClassMap = {
  full: 'w-full',
  auto: 'w-auto',
};

const Button = ({
  icon,
  bgColor = '#3B82F6',
  color = '#ffffff',
  size = 'md',
  text,
  borderRadius = '10px',
  width = 'auto',
  variant = 'default',
  className,
  ...props
}) => {
  const { setIsClicked, initialState } = useStateContext();

  const sizeClasses = sizeClassMap[size] || sizeClassMap.md;
  const widthClasses = widthClassMap[width] || widthClassMap.auto;

  return (
    <ShadcnButton
      type='button'
      onClick={() => setIsClicked(initialState)}
      variant={variant}
      style={{ backgroundColor: bgColor, color, borderRadius }}
      className={cn(sizeClasses, widthClasses, 'rounded-lg hover:opacity-90 transition focus:outline-none focus:ring-2 focus:ring-offset-0 focus:ring-blue-400 hover:drop-shadow-xl', className)}
      {...props}
    >
      {icon ? <span className='mr-2 inline-flex'>{icon}</span> : null}
      {text}
    </ShadcnButton>
  );
};

export default Button;
