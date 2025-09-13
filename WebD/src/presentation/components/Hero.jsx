import React from 'react';
import { discount } from '../../assets/index.js';
import Lottie from 'lottie-react';
import animationData from '../../assets/zljP1VcNa6.json';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { ArrowRight, Sparkles, Shield, Zap } from 'lucide-react';

const Hero = () => {
    return (
        <section id='home' className='min-h-screen flex flex-col lg:flex-row items-center justify-center px-4 py-16 relative overflow-hidden bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900'>
			{/* Background gradients */}
			<div className='absolute inset-0 bg-gradient-to-br from-cyan-500/5 via-transparent to-blue-600/5' />
			<div className='absolute top-0 right-0 w-96 h-96 bg-gradient-to-bl from-cyan-400/10 to-transparent rounded-full blur-3xl' />
			<div className='absolute bottom-0 left-0 w-96 h-96 bg-gradient-to-tr from-blue-500/10 to-transparent rounded-full blur-3xl' />
			
			{/* Main Content */}
			<div className='flex-1 flex flex-col lg:flex-row items-center justify-between w-full max-w-7xl mx-auto relative z-10'>
				{/* Left Content */}
				<div className='flex-1 flex flex-col space-y-8 lg:pr-12'>
					{/* Discount Badge */}
					<Card className='w-fit bg-gradient-to-r from-cyan-500/20 to-blue-600/20 border border-cyan-400/30 backdrop-blur-sm'>
						<CardContent className='p-4 flex items-center space-x-3'>
							<Badge variant="secondary" className='bg-cyan-500/20 text-cyan-300 border-cyan-400/30'>
								<Sparkles className='w-4 h-4 mr-2' />
								20% OFF
							</Badge>
							<span className='text-white/90 text-sm'>
								Discount for <span className='font-semibold text-cyan-300'>1 Month</span> Account
							</span>
						</CardContent>
					</Card>

					{/* Main Heading */}
					<div className='space-y-4'>
						<h1 className='text-4xl md:text-6xl lg:text-7xl font-bold text-white leading-tight'>
							The Next{' '}
							<span className='bg-gradient-to-r from-cyan-400 via-blue-400 to-purple-400 bg-clip-text text-transparent'>
								Generation
							</span>
						</h1>
						<h2 className='text-3xl md:text-5xl lg:text-6xl font-bold text-white/90'>
							Payment Method
						</h2>
					</div>

					{/* Description */}
					<p className='text-lg text-white/70 max-w-2xl leading-relaxed'>
						Our team of experts uses a methodology to identify the credit cards most likely to fit your needs. 
						We examine annual percentage rates, annual fees, and more.
					</p>

					{/* Features */}
					<div className='flex flex-wrap gap-4'>
						<Badge variant="outline" className='border-cyan-400/30 text-cyan-300 px-4 py-2'>
							<Shield className='w-4 h-4 mr-2' />
							Secure Payments
						</Badge>
						<Badge variant="outline" className='border-blue-400/30 text-blue-300 px-4 py-2'>
							<Zap className='w-4 h-4 mr-2' />
							Fast Processing
						</Badge>
						<Badge variant="outline" className='border-purple-400/30 text-purple-300 px-4 py-2'>
							<Sparkles className='w-4 h-4 mr-2' />
							Premium Features
						</Badge>
					</div>

					{/* CTA Buttons */}
					<div className='flex flex-col sm:flex-row gap-4'>
						<Button size="lg" className='bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-600 hover:to-blue-700 text-white px-8 py-4 text-lg font-semibold'>
							Get Started
							<ArrowRight className='ml-2 w-5 h-5' />
						</Button>
						<Button variant="outline" size="lg" className='border-white/20 text-white hover:bg-white/10 px-8 py-4 text-lg'>
							Learn More
						</Button>
					</div>
				</div>

				{/* Right Content - Animation */}
				<div className='flex-1 flex justify-center lg:justify-end mt-12 lg:mt-0'>
					<Card className='relative w-full max-w-lg bg-gradient-to-br from-white/5 to-white/10 backdrop-blur-sm border-white/20'>
						<CardContent className='p-8'>
							<div className='relative w-full h-80'>
								<Lottie
									animationData={animationData}
									loop={true}
									autoplay={true}
									style={{ width: '100%', height: '100%' }}
									className='animate-float'
								/>
								<div className='absolute -z-10 w-[40%] h-[40%] right-6 top-10 bg-gradient-to-br from-cyan-400/30 to-blue-600/30 rounded-full blur-3xl animate-pulse' />
								<div className='absolute -z-10 w-[60%] h-[60%] left-6 bottom-10 bg-gradient-to-tr from-purple-400/20 to-pink-500/20 rounded-full blur-3xl animate-pulse' />
							</div>
						</CardContent>
					</Card>
				</div>
			</div>
		</section>
	);
};

export default Hero;
