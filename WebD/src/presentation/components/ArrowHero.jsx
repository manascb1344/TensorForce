import React from 'react';
import { Button } from '@/components/ui/button';
import { ArrowRight } from 'lucide-react';

const ArrowHero = () => {
	const companies = [
		'Stripe', 'PayPal', 'Square', 'Adyen', 'Razorpay', 'Rapyd',
		'Klarna', 'Afterpay', 'Affirm', 'Sezzle', 'Splitit', 'Quadpay',
		'Apple Pay', 'Google Pay', 'Amazon Pay', 'Shopify', 'WooCommerce',
		'Magento', 'BigCommerce', 'Squarespace', 'Wix', 'Webflow'
	];

	return (
		<section className='bg-white py-20 lg:py-32'>
			<div className='max-w-7xl mx-auto px-4 sm:px-6 lg:px-8'>
				{/* Announcement Banner */}
				<div className='text-center mb-12'>
					<div className='inline-flex items-center px-4 py-2 bg-blue-50 text-blue-700 rounded-full text-sm font-medium mb-8'>
						<span className='w-2 h-2 bg-blue-500 rounded-full mr-2'></span>
						Announcing our $110M fundraise. 
						<a href='#' className='ml-1 underline hover:no-underline'>Read more →</a>
					</div>
				</div>

				{/* Main Hero Content */}
				<div className='text-center max-w-4xl mx-auto'>
					<h1 className='text-5xl md:text-6xl lg:text-7xl font-bold text-gray-900 leading-tight mb-8'>
						<span className='block'>Accelerating</span>
						<span className='block text-blue-600'>healthcare</span>
						<span className='block'>payments</span>
					</h1>
					
					<p className='text-xl text-gray-600 mb-12 max-w-3xl mx-auto leading-relaxed'>
						Arrow enables fast and accurate healthcare payments for<br />
						both healthcare providers and health plans
					</p>

					<div className='flex flex-col sm:flex-row gap-4 justify-center mb-16'>
						<Button 
							size="lg" 
							className='bg-blue-600 hover:bg-blue-700 text-white px-8 py-4 text-lg font-semibold'
						>
							Get access
							<ArrowRight className='ml-2 w-5 h-5' />
						</Button>
					</div>
				</div>

				{/* Company Logos */}
				<div className='text-center'>
					<p className='text-sm text-gray-500 mb-8'>Built by leaders from</p>
					<div className='grid grid-cols-6 md:grid-cols-8 lg:grid-cols-11 gap-8 items-center justify-items-center'>
						{companies.map((company, index) => (
							<div 
								key={index}
								className='text-gray-400 text-sm font-medium hover:text-gray-600 transition-colors duration-200'
							>
								{company}
							</div>
						))}
					</div>
				</div>
			</div>
		</section>
	);
};

export { ArrowHero };
