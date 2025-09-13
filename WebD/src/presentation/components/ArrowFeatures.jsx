import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { CheckCircle, Zap, TrendingUp, AlertTriangle, Clock, DollarSign } from 'lucide-react';

const ArrowFeatures = () => {
	const claimsFeatures = [
		{
			icon: CheckCircle,
			title: 'Error Detection.',
			description: 'Catch errors in claims before submission to prevent downstream denials.'
		},
		{
			icon: TrendingUp,
			title: 'Predictive Analytics.',
			description: 'Understand how much each claim will be paid and when prior to submission.'
		},
		{
			icon: Clock,
			title: 'Claim Status.',
			description: 'Get fully detailed, real-time claim status updates and alerts direct from payers.'
		},
		{
			icon: AlertTriangle,
			title: 'Denial Management.',
			description: 'Get instant alerts for denied claims and understand the root cause to fix with one click.'
		}
	];

	const precisionFeatures = [
		{
			icon: DollarSign,
			title: 'EOB & ERA Ingestion.',
			description: 'Simplifies EOB and ERA data ingestion into centralized, user-friendly format.'
		},
		{
			icon: TrendingUp,
			title: 'Revenue Intelligence.',
			description: 'Unprecedented visibility into your revenue cycle with actionable insights.'
		},
		{
			icon: CheckCircle,
			title: 'Payment Integrity.',
			description: 'Monitor underpayments and overpayments according to payer contracts.'
		},
		{
			icon: Zap,
			title: 'Bank Reconciliation.',
			description: 'Automatic revenue reconciliation to match posted payments with bank deposits.'
		}
	];

	return (
		<section id='providers' className='bg-white py-20 lg:py-32'>
			<div className='max-w-7xl mx-auto px-4 sm:px-6 lg:px-8'>
				{/* Claims Acceleration Section */}
				<div className='mb-32'>
					<div className='grid lg:grid-cols-2 gap-16 items-center mb-16'>
						{/* Left Content */}
						<div className='space-y-8'>
							<div className='space-y-4'>
								<p className='text-sm font-semibold text-blue-600 uppercase tracking-wide'>
									For Providers
								</p>
								<h2 className='text-4xl md:text-5xl font-bold text-gray-900 leading-tight'>
									<span className='block'>Claims Acceleration.</span>
									<span className='block text-blue-600'>Lightning fast payments.</span>
								</h2>
							</div>
						</div>

						{/* Right Content - Visual Placeholder */}
						<div className='relative'>
							<div className='bg-gradient-to-br from-blue-50 to-indigo-100 rounded-2xl p-8 h-80 flex items-center justify-center'>
								<div className='text-center'>
									<div className='w-16 h-16 bg-blue-600 rounded-lg flex items-center justify-center mx-auto mb-4'>
										<Zap className='w-8 h-8 text-white' />
									</div>
									<h3 className='text-lg font-semibold text-gray-900 mb-2'>Claims Dashboard</h3>
									<p className='text-gray-600'>Real-time processing status</p>
								</div>
							</div>
						</div>
					</div>

					{/* Features Grid */}
					<div className='grid md:grid-cols-2 gap-8'>
						{claimsFeatures.map((feature, index) => (
							<Card key={index} className='border border-gray-200 hover:shadow-lg transition-shadow duration-200'>
								<CardContent className='p-6'>
									<div className='flex items-start space-x-4'>
										<div className='flex-shrink-0 w-12 h-12 bg-blue-50 rounded-lg flex items-center justify-center'>
											<feature.icon className='w-6 h-6 text-blue-600' />
										</div>
										<div className='flex-1'>
											<h3 className='text-lg font-semibold text-gray-900 mb-2'>
												{feature.title}
											</h3>
											<p className='text-gray-600 leading-relaxed'>
												{feature.description}
											</p>
										</div>
									</div>
								</CardContent>
							</Card>
						))}
					</div>
				</div>

				{/* Precision Payments Section */}
				<div className='grid lg:grid-cols-2 gap-16 items-center'>
					{/* Left Content - Visual */}
					<div className='relative order-2 lg:order-1'>
						<div className='bg-gradient-to-br from-green-50 to-emerald-100 rounded-2xl p-8 h-80 flex items-center justify-center'>
							<div className='text-center'>
								<div className='w-16 h-16 bg-green-600 rounded-lg flex items-center justify-center mx-auto mb-4'>
									<DollarSign className='w-8 h-8 text-white' />
								</div>
								<h3 className='text-lg font-semibold text-gray-900 mb-2'>Payment Analytics</h3>
								<p className='text-gray-600'>Precision tracking dashboard</p>
							</div>
						</div>
					</div>

					{/* Right Content */}
					<div className='space-y-8 order-1 lg:order-2'>
						<div className='space-y-4'>
							<p className='text-sm font-semibold text-blue-600 uppercase tracking-wide'>
								For Providers
							</p>
							<h2 className='text-4xl md:text-5xl font-bold text-gray-900 leading-tight'>
								<span className='block'>Precision Payments.</span>
								<span className='block text-green-600'>Accuracy to the penny.</span>
							</h2>
						</div>
					</div>
				</div>

				{/* Precision Features Grid */}
				<div className='grid md:grid-cols-2 gap-8 mt-16'>
					{precisionFeatures.map((feature, index) => (
						<Card key={index} className='border border-gray-200 hover:shadow-lg transition-shadow duration-200'>
							<CardContent className='p-6'>
								<div className='flex items-start space-x-4'>
									<div className='flex-shrink-0 w-12 h-12 bg-green-50 rounded-lg flex items-center justify-center'>
										<feature.icon className='w-6 h-6 text-green-600' />
									</div>
									<div className='flex-1'>
										<h3 className='text-lg font-semibold text-gray-900 mb-2'>
											{feature.title}
										</h3>
										<p className='text-gray-600 leading-relaxed'>
											{feature.description}
										</p>
									</div>
								</div>
							</CardContent>
						</Card>
					))}
				</div>
			</div>
		</section>
	);
};

export { ArrowFeatures };
