import React from 'react';
import styles from '../../style.js';
import { discount } from '../../assets/index.js';
import GetStarted from './GetStarted';
import Button from './Button';
import Lottie from 'lottie-react';
import animationData from '../../assets/zljP1VcNa6.json';
import { Card, CardContent } from '@/components/ui/card';

const Hero = () => {
    return (
        <section id='home' className={`flex md:flex-row flex-col ${styles.paddingY} relative overflow-hidden`}>
			{/* Background gradients */}
			<div className='absolute inset-0 bg-gradient-to-br from-cyan-500/5 via-transparent to-blue-600/5' />
			<div className='absolute top-0 right-0 w-96 h-96 bg-gradient-to-bl from-cyan-400/10 to-transparent rounded-full blur-3xl' />
			<div className='absolute bottom-0 left-0 w-96 h-96 bg-gradient-to-tr from-blue-500/10 to-transparent rounded-full blur-3xl' />
			
			<div
                className={`flex-1 ${styles.flexStart} flex-col xl:px-0 sm:px-16 px-6 relative z-10`}
			>
                <Card className='flex flex-row items-center py-[6px] px-4 bg-gradient-to-r from-cyan-500/20 to-blue-600/20 border border-cyan-400/30 rounded-[12px] mb-4 glass-card elevated hover:scale-105 transition-all duration-300 animate-pulse'>
					<CardContent className="p-0 flex flex-row items-center">
						<img src={discount} alt='discount' className='w-[32px] h-[32px] animate-bounce' />
						<p className={`${styles.paragraph} ml-2 text-white/90`}>
							<span className='text-cyan-300 font-bold'>20%</span> Discount For <span className='text-white font-bold'>1 Month</span> Account
						</p>
					</CardContent>
				</Card>

				<div className='flex flex-row justify-between items-center w-full'>
                    <h1 className='flex-1 font-poppins font-semibold ss:text-[64px] text-[42px] text-white/95 ss:leading-[92px] leading-[60px] animate-fade-in-up'>
                        The Next <br className='sm:block hidden' /> <span className='text-gradient bg-gradient-to-r from-cyan-400 via-blue-400 to-purple-400 bg-clip-text text-transparent animate-gradient-x'>Generation</span>{' '}
					</h1>
					<div className='ss:flex hidden md:mr-4 mr-0'>
                        <GetStarted />
					</div>
				</div>

                <h1 className='font-poppins font-semibold ss:text-[56px] text-[36px] text-white/90 ss:leading-[84px] leading-[52px] w-full animate-fade-in-up animation-delay-200'>
                    Payment Method.
				</h1>
                <p className={`${styles.paragraph} max-w-[560px] mt-5 text-white/70 animate-fade-in-up animation-delay-400`}>
                    Our team of experts uses a methodology to identify the credit cards most likely to fit your needs. We examine annual percentage rates, annual fees.
				</p>
			</div>

            <div className={`flex-1 flex ${styles.flexCenter} md:my-0 my-10 relative`}>
				<div className='relative w-full h-full max-w-lg'>
					<Lottie
						animationData={animationData}
						loop={true}
						autoplay={true}
						style={{ width: '100%', height: '100%' }}
						className='animate-float'
					/>
					<div className='absolute -z-10 w-[40%] h-[40%] right-6 top-10 bg-gradient-to-br from-cyan-400/30 to-blue-600/30 rounded-full blur-3xl animate-pulse' />
					<div className='absolute -z-10 w-[60%] h-[60%] left-6 bottom-10 bg-gradient-to-tr from-purple-400/20 to-pink-500/20 rounded-full blur-3xl animate-pulse animation-delay-1000' />
				</div>
			</div>

			<div className={`ss:hidden ${styles.flexCenter} animate-fade-in-up animation-delay-600`}>
                <GetStarted />
			</div>
		</section>
	);
};

export default Hero;
