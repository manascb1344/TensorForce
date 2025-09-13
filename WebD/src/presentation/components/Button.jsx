import React from 'react';
import { Button as ShadcnButton } from '@/components/ui/button';
import { cn } from '@/lib/utils';

const Button = ({ 
  label, 
  variant = 'primary', 
  size = 'md', 
  className = '', 
  onClick, 
  leftIcon, 
  rightIcon, 
  type = 'button',
  children,
  ...props 
}) => {
  const shadcnVariant = variant === 'primary' ? 'default' : 
                       variant === 'ghost' ? 'ghost' : 
                       variant === 'secondary' ? 'secondary' : 'default';

  const shadcnSize = size === 'sm' ? 'sm' : 
                    size === 'lg' ? 'lg' : 'default';

  return (
    <ShadcnButton 
      type={type} 
      variant={shadcnVariant}
      size={shadcnSize}
      className={cn('font-poppins font-medium', className)} 
      onClick={onClick}
      {...props}
    >
      {leftIcon ? <span className='mr-2 inline-flex'>{leftIcon}</span> : null}
      {children || <span>{label}</span>}
      {rightIcon ? <span className='ml-2 inline-flex'>{rightIcon}</span> : null}
    </ShadcnButton>
  );
};

export default Button;
