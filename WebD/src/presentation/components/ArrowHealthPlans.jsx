import React from 'react';
import { Card, CardContent } from '@/components/ui/card';
import { Shield, Database, DollarSign, Zap, Users, FileText, Building2, Calendar, CreditCard } from 'lucide-react';

const ArrowHealthPlans = () => {
	const coreExchangeFeatures = [
		{
			icon: Shield,
			title: 'Claim Adjudication.',
			description: 'Automated claim adjudication to reduce manual workload.'
		},
		{
			icon: Database,
			title: 'EHR Data.',
			description: 'Full clinical data exchange to enable value-based care models.'
		},
		{
			icon: DollarSign,
			title: 'Payment Integrity.',
			description: 'Pre-pay payment integrity to ensure accurate payouts.'
		},
		{
			icon: Zap,
			title: 'Money Movement.',
			description: 'Real-time payment facilitation with easier ERA messaging.'
		}
	];

	const dataPoints = [
		{ icon: FileText, label: 'Contract' },
		{ icon: Building2, label: 'Chargemaster' },
		{ icon: Users, label: 'Facilities' },
		{ icon: Calendar, label: 'Patients' },
		{ icon: CreditCard, label: 'Fee schedules' },
		{ icon: Database, label: 'Providers' }
	];

	return (
		<section id='healthplans' className='bg-gray-50 py-20 lg:py-32'>
			<div className='max-w-7xl mx-auto px-4 sm:px-6 lg:px-8'>
				<div className='grid lg:grid-cols-2 gap-16 items-center mb-16'>
					{/* Left Content */}
					<div className='space-y-8'>
						<div className='space-y-4'>
							<p className='text-sm font-semibold text-blue-600 uppercase tracking-wide'>
								For Health plans
							</p>
							<h2 className='text-4xl md:text-5xl font-bold text-gray-900 leading-tight'>
								Core Exchange.
							</h2>
							<p className='text-lg text-gray-600 leading-relaxed'>
								Core Exchange enables real-time payments for health plans via automated claim operations and money movement.
							</p>
						</div>
					</div>

					{/* Right Content - Visual */}
					<div className='relative'>
						<div className='bg-gradient-to-br from-purple-50 to-indigo-100 rounded-2xl p-8 h-80 flex items-center justify-center'>
							<div className='text-center'>
								<div className='w-16 h-16 bg-purple-600 rounded-lg flex items-center justify-center mx-auto mb-4'>
									<Shield className='w-8 h-8 text-white' />
								</div>
								<h3 className='text-lg font-semibold text-gray-900 mb-2'>Core Exchange</h3>
								<p className='text-gray-600'>Real-time payment platform</p>
							</div>
						</div>
					</div>
				</div>

				{/* Features Sections */}
				<div className='grid lg:grid-cols-2 gap-16 mb-16'>
					{/* Claims Acceleration */}
					<div className='space-y-8'>
						<h3 className='text-2xl font-bold text-gray-900'>Claims Acceleration</h3>
						<div className='space-y-6'>
							{coreExchangeFeatures.slice(0, 2).map((feature, index) => (
								<Card key={index} className='border border-gray-200 hover:shadow-lg transition-shadow duration-200'>
									<CardContent className='p-6'>
										<div className='flex items-start space-x-4'>
											<div className='flex-shrink-0 w-12 h-12 bg-purple-50 rounded-lg flex items-center justify-center'>
												<feature.icon className='w-6 h-6 text-purple-600' />
											</div>
											<div className='flex-1'>
												<h4 className='text-lg font-semibold text-gray-900 mb-2'>
													{feature.title}
												</h4>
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

					{/* Precision Payments */}
					<div className='space-y-8'>
						<h3 className='text-2xl font-bold text-gray-900'>Precision Payments</h3>
						<div className='space-y-6'>
							{coreExchangeFeatures.slice(2, 4).map((feature, index) => (
								<Card key={index} className='border border-gray-200 hover:shadow-lg transition-shadow duration-200'>
									<CardContent className='p-6'>
										<div className='flex items-start space-x-4'>
											<div className='flex-shrink-0 w-12 h-12 bg-green-50 rounded-lg flex items-center justify-center'>
												<feature.icon className='w-6 h-6 text-green-600' />
											</div>
											<div className='flex-1'>
												<h4 className='text-lg font-semibold text-gray-900 mb-2'>
													{feature.title}
												</h4>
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
				</div>

				{/* Data Points Grid */}
				<div className='bg-white rounded-2xl p-8 border border-gray-200'>
					<div className='grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-8'>
						{dataPoints.map((point, index) => (
							<div key={index} className='text-center'>
								<div className='w-12 h-12 bg-gray-100 rounded-lg flex items-center justify-center mx-auto mb-3'>
									<point.icon className='w-6 h-6 text-gray-600' />
								</div>
								<p className='text-sm font-medium text-gray-900'>{point.label}</p>
							</div>
						))}
					</div>
				</div>
			</div>
		</section>
	);
};

export { ArrowHealthPlans };
