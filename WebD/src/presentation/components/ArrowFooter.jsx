import React from 'react';
import { Github, Twitter, Linkedin } from 'lucide-react';

const ArrowFooter = () => {
	const companyLinks = [
		{ name: 'About us', href: '#' },
		{ name: 'Blog', href: '/blog' },
		{ name: 'Careers', href: 'https://hellowalnut.notion.site/Careers-Arrow-7f8be4d6474f4d1fa036a4ed1cac42bb' }
	];

	const socialLinks = [
		{ name: 'LinkedIn', href: 'https://www.linkedin.com/company/arrowhq', icon: Linkedin },
		{ name: 'Twitter/X', href: 'https://x.com/Arrow_Payments', icon: Twitter }
	];

	const legalLinks = [
		{ name: 'Terms & Conditions', href: '/termsandconditions' },
		{ name: 'Privacy Policy', href: '/privacypolicy' }
	];

	return (
		<footer className='bg-white border-t border-gray-200 py-16'>
			<div className='max-w-7xl mx-auto px-4 sm:px-6 lg:px-8'>
				<div className='grid md:grid-cols-4 gap-8 mb-12'>
					{/* Logo */}
					<div className='md:col-span-1'>
						<div className='flex items-center mb-4'>
							<div className='w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center'>
								<span className='text-white font-bold text-lg'>A</span>
							</div>
							<span className='ml-2 text-xl font-bold text-gray-900'>Arrow</span>
						</div>
					</div>

					{/* Company Links */}
					<div>
						<h3 className='text-sm font-semibold text-gray-900 uppercase tracking-wide mb-4'>
							Company
						</h3>
						<ul className='space-y-3'>
							{companyLinks.map((link) => (
								<li key={link.name}>
									<a
										href={link.href}
										className='text-gray-600 hover:text-gray-900 transition-colors duration-200'
									>
										{link.name}
									</a>
								</li>
							))}
						</ul>
					</div>

					{/* Social Links */}
					<div>
						<h3 className='text-sm font-semibold text-gray-900 uppercase tracking-wide mb-4'>
							Social
						</h3>
						<ul className='space-y-3'>
							{socialLinks.map((link) => (
								<li key={link.name}>
									<a
										href={link.href}
										className='flex items-center text-gray-600 hover:text-gray-900 transition-colors duration-200'
									>
										<link.icon className='w-4 h-4 mr-2' />
										{link.name}
									</a>
								</li>
							))}
						</ul>
					</div>

					{/* Legal Links */}
					<div>
						<h3 className='text-sm font-semibold text-gray-900 uppercase tracking-wide mb-4'>
							Legal
						</h3>
						<ul className='space-y-3'>
							{legalLinks.map((link) => (
								<li key={link.name}>
									<a
										href={link.href}
										className='text-gray-600 hover:text-gray-900 transition-colors duration-200'
									>
										{link.name}
									</a>
								</li>
							))}
						</ul>
					</div>
				</div>

				{/* Bottom Border */}
				<div className='border-t border-gray-200 pt-8'>
					<div className='flex flex-col md:flex-row justify-between items-center'>
						<p className='text-gray-500 text-sm'>
							© 2025 Arrow. All rights reserved.
						</p>
						<div className='mt-4 md:mt-0'>
							<a
								href='https://github.com'
								className='text-gray-400 hover:text-gray-600 transition-colors duration-200'
							>
								<Github className='w-5 h-5' />
							</a>
						</div>
					</div>
				</div>
			</div>
		</footer>
	);
};

export { ArrowFooter };
