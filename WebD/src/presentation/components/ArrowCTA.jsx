import React from 'react';
import { Button } from '@/components/ui/button';
import { ArrowRight } from 'lucide-react';

const ArrowCTA = () => {
	return (
		<section className='bg-blue-600 py-20 lg:py-32'>
			<div className='max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center'>
				<h2 className='text-4xl md:text-5xl lg:text-6xl font-bold text-white leading-tight mb-8'>
					Join the future of healthcare payments.
				</h2>
				
				<div className='flex flex-col sm:flex-row gap-4 justify-center'>
					<Button 
						size="lg" 
						variant="secondary"
						className='bg-white text-blue-600 hover:bg-gray-50 px-8 py-4 text-lg font-semibold'
					>
						Get Started
					</Button>
					<Button 
						size="lg" 
						variant="outline"
						className='border-white text-white hover:bg-white hover:text-blue-600 px-8 py-4 text-lg font-semibold'
					>
						Get access
						<ArrowRight className='ml-2 w-5 h-5' />
					</Button>
				</div>
			</div>
		</section>
	);
};

export { ArrowCTA };
