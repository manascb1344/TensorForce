import { features } from '../../shared/constants/appConstants.js';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Star, Shield, Send, TrendingUp, Users, Zap } from 'lucide-react';

// Icon mapping
const iconMap = {
	star: Star,
	shield: Shield,
	send: Send,
};

const FeatureCard = ({ icon, title, content, index }) => {
	const IconComponent = iconMap[icon] || Star;
	
	return (
		<Card className='group hover:scale-105 transition-all duration-300 hover:shadow-2xl hover:shadow-cyan-500/20 bg-gradient-to-br from-white/5 to-white/10 backdrop-blur-sm border-white/20'>
			<CardContent className='p-6'>
				<div className='flex items-start space-x-4'>
					<div className='flex-shrink-0 w-12 h-12 rounded-full bg-gradient-to-br from-cyan-500/20 to-blue-600/20 border border-cyan-400/30 group-hover:from-cyan-400/30 group-hover:to-blue-500/30 group-hover:border-cyan-300/50 transition-all duration-300 flex items-center justify-center'>
						<IconComponent className='w-6 h-6 text-cyan-300 group-hover:scale-110 transition-transform duration-300' />
					</div>
					<div className='flex-1 space-y-2'>
						<h4 className='font-semibold text-white text-lg group-hover:text-cyan-300 transition-colors duration-300'>
							{title}
						</h4>
						<p className='text-white/70 text-base group-hover:text-white/90 transition-colors duration-300 leading-relaxed'>
							{content}
						</p>
					</div>
				</div>
			</CardContent>
		</Card>
	);
};

const Business = () => {
	return (
		<section id='features' className='py-20 px-4 relative overflow-hidden bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900'>
			{/* Background gradients */}
			<div className='absolute inset-0 bg-gradient-to-br from-cyan-500/5 via-transparent to-blue-600/5' />
			<div className='absolute top-0 right-0 w-96 h-96 bg-gradient-to-bl from-cyan-400/10 to-transparent rounded-full blur-3xl' />
			<div className='absolute bottom-0 left-0 w-96 h-96 bg-gradient-to-tr from-blue-500/10 to-transparent rounded-full blur-3xl' />
			
			<div className='max-w-7xl mx-auto relative z-10'>
				<div className='grid lg:grid-cols-2 gap-16 items-center'>
					{/* Left Content */}
					<div className='space-y-8'>
						<div className='space-y-6'>
							<h2 className='text-4xl md:text-5xl lg:text-6xl font-bold text-white leading-tight'>
								You make the trades,{' '}
								<span className='bg-gradient-to-r from-cyan-400 via-blue-400 to-purple-400 bg-clip-text text-transparent'>
									we'll handle
								</span>{' '}
								the data.
							</h2>
							<p className='text-lg text-white/70 max-w-2xl leading-relaxed'>
								With the right trading platform, you can improve your financial
								portfolio by making informed decisions, earning profits, and saving on
								transaction fees.
							</p>
						</div>

						<Button 
							size="lg" 
							className='bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-600 hover:to-blue-700 text-white px-8 py-4 text-lg font-semibold'
						>
							Get Started
						</Button>
					</div>

					{/* Right Content - Features Grid */}
					<div className='grid gap-6'>
						{features.map((feature, index) => (
							<FeatureCard key={feature.id} {...feature} index={index} />
						))}
					</div>
				</div>
			</div>
		</section>
	);
};

export default Business;
