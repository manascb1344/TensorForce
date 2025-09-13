import { feedback } from '../../shared/constants/appConstants.js';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Star, Quote } from 'lucide-react';

const Testimonials = () => (
	<section
		id='clients'
		className='py-20 px-4 relative overflow-hidden bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900'
	>
		{/* Enhanced background gradients */}
		<div className='absolute z-[0] w-[60%] h-[60%] -right-[50%] rounded-full bg-gradient-to-l from-cyan-500/20 to-blue-600/20 blur-3xl' />
		<div className='absolute z-[0] w-[40%] h-[40%] -left-[30%] top-1/2 rounded-full bg-gradient-to-r from-purple-500/10 to-pink-500/10 blur-3xl' />

		<div className='max-w-7xl mx-auto relative z-10'>
			{/* Header */}
			<div className='text-center mb-16'>
				<h2 className='text-4xl md:text-5xl lg:text-6xl font-bold text-white leading-tight mb-6'>
					What people are{' '}
					<span className='bg-gradient-to-r from-cyan-400 via-blue-400 to-purple-400 bg-clip-text text-transparent'>
						saying
					</span>{' '}
					about us
				</h2>
			</div>

			{/* Testimonials Grid */}
			<div className='grid md:grid-cols-2 lg:grid-cols-3 gap-8'>
				{feedback.map((card, index) => (
					<Card 
						key={card.id} 
						className='group hover:scale-105 transition-all duration-300 hover:shadow-2xl hover:shadow-cyan-500/20 bg-gradient-to-br from-white/5 to-white/10 backdrop-blur-sm border-white/20'
					>
						<CardHeader className='pb-4'>
							<div className='flex items-center justify-between mb-4'>
								<div className='flex items-center space-x-1'>
									{[...Array(5)].map((_, i) => (
										<Star 
											key={i} 
											className='w-4 h-4 fill-yellow-400 text-yellow-400' 
										/>
									))}
								</div>
								<Quote className='w-6 h-6 text-cyan-400/60' />
							</div>
							<div className='flex items-center space-x-3'>
								<div className='w-12 h-12 rounded-full bg-gradient-to-br from-cyan-500/20 to-blue-600/20 border border-cyan-400/30 flex items-center justify-center'>
									<span className='text-cyan-300 font-bold text-lg'>
										{card.name.charAt(0)}
									</span>
								</div>
								<div>
									<h4 className='font-semibold text-white text-lg'>{card.name}</h4>
									<p className='text-white/60 text-sm'>{card.designation}</p>
								</div>
							</div>
						</CardHeader>
						<CardContent>
							<p className='text-white/80 leading-relaxed italic'>
								"{card.content}"
							</p>
						</CardContent>
					</Card>
				))}
			</div>
		</div>
	</section>
);

export default Testimonials;
