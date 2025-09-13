import React from 'react';
import { Button } from '@/components/ui/button';
import { Menu, X } from 'lucide-react';
import { useState } from 'react';

const ArrowHeader = () => {
	const [isMenuOpen, setIsMenuOpen] = useState(false);

	const navigation = [
		{ name: 'Mission', href: '#mission' },
		{ name: 'Providers', href: '#providers' },
		{ name: 'Health Plans', href: '#healthplans' },
		{ name: 'Careers', href: 'https://hellowalnut.notion.site/Careers-Arrow-7f8be4d6474f4d1fa036a4ed1cac42bb' },
		{ name: 'Blog', href: '/blog' },
	];

	return (
		<header className='bg-white border-b border-gray-200 sticky top-0 z-50'>
			<div className='max-w-7xl mx-auto px-4 sm:px-6 lg:px-8'>
				<div className='flex justify-between items-center h-16'>
					{/* Logo */}
					<div className='flex-shrink-0'>
						<a href='/' className='flex items-center'>
							<div className='w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center'>
								<span className='text-white font-bold text-lg'>A</span>
							</div>
							<span className='ml-2 text-xl font-bold text-gray-900'>Arrow</span>
						</a>
					</div>

					{/* Desktop Navigation */}
					<nav className='hidden md:flex space-x-8'>
						{navigation.map((item) => (
							<a
								key={item.name}
								href={item.href}
								className='text-gray-600 hover:text-gray-900 px-3 py-2 text-sm font-medium transition-colors duration-200'
							>
								{item.name}
							</a>
						))}
					</nav>

					{/* CTA Button */}
					<div className='hidden md:flex items-center space-x-4'>
						<Button 
							className='bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 text-sm font-medium'
						>
							Get access
						</Button>
					</div>

					{/* Mobile menu button */}
					<div className='md:hidden'>
						<Button
							variant="ghost"
							size="sm"
							onClick={() => setIsMenuOpen(!isMenuOpen)}
							className='p-2'
						>
							{isMenuOpen ? (
								<X className='h-6 w-6' />
							) : (
								<Menu className='h-6 w-6' />
							)}
						</Button>
					</div>
				</div>

				{/* Mobile Navigation */}
				{isMenuOpen && (
					<div className='md:hidden border-t border-gray-200 py-4'>
						<div className='space-y-2'>
							{navigation.map((item) => (
								<a
									key={item.name}
									href={item.href}
									className='block px-3 py-2 text-base font-medium text-gray-600 hover:text-gray-900 hover:bg-gray-50 rounded-md'
									onClick={() => setIsMenuOpen(false)}
								>
									{item.name}
								</a>
							))}
							<div className='pt-4'>
								<Button className='w-full bg-blue-600 hover:bg-blue-700 text-white'>
									Get access
								</Button>
							</div>
						</div>
					</div>
				)}
			</div>
		</header>
	);
};

export { ArrowHeader };
