import React from 'react';

const ArrowMission = () => {
	return (
		<section id='mission' className='bg-gray-50 py-20 lg:py-32'>
			<div className='max-w-7xl mx-auto px-4 sm:px-6 lg:px-8'>
				<div className='grid lg:grid-cols-2 gap-16 items-center'>
					{/* Left Content */}
					<div className='space-y-8'>
						<div className='space-y-6'>
							<p className='text-sm font-semibold text-blue-600 uppercase tracking-wide'>
								Our Mission
							</p>
							<h2 className='text-4xl md:text-5xl lg:text-6xl font-bold text-gray-900 leading-tight'>
								<span className='block'>Bringing speed</span>
								<span className='block'>and transparency</span>
								<span className='block'>to healthcare</span>
								<span className='block'>payments</span>
							</h2>
						</div>
						
						<div className='space-y-6 text-lg text-gray-600 leading-relaxed'>
							<p>
								Healthcare is broken. Especially paying for it. The current system is slow, messy, and a terrible experience for patients, providers, and health plans.
							</p>
							<p className='font-semibold text-gray-900'>
								We deserve better.
							</p>
							<p>
								That's why we're building a new era of healthcare payments with speed, accuracy, and transparency built-in.
							</p>
						</div>
					</div>

					{/* Right Content - Visual */}
					<div className='relative'>
						<div className='bg-gradient-to-br from-blue-50 to-indigo-100 rounded-2xl p-8 h-96 flex items-center justify-center'>
							<div className='text-center'>
								<div className='w-24 h-24 bg-blue-600 rounded-full flex items-center justify-center mx-auto mb-4'>
									<span className='text-white text-2xl font-bold'>A</span>
								</div>
								<h3 className='text-xl font-semibold text-gray-900 mb-2'>Arrow Platform</h3>
								<p className='text-gray-600'>Revolutionizing healthcare payments</p>
							</div>
						</div>
					</div>
				</div>
			</div>
		</section>
	);
};

export { ArrowMission };
