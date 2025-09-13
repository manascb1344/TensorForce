import { quotes } from '../../assets/index.js';
import { Card, CardContent } from '@/components/ui/card';

const FeedbackCard = ({ content, name, title, img }) => (
    <Card className='flex justify-between flex-col px-8 py-10 rounded-2xl max-w-[370px] md:mr-10 sm:mr-5 mr-0 my-5 feedback-card glass-card elevated hover:scale-105 hover:shadow-2xl hover:shadow-cyan-500/20 transition-all duration-300 group border border-white/10 hover:border-cyan-400/30'>
		<CardContent className="p-0">
			<img
				src={quotes}
				alt='double_quotes'
				className='w-[42px] h-[27px] object-contain group-hover:scale-110 transition-transform duration-300'
			/>
			<p className='font-poppins font-normal text-[18px] leading-[30px] text-white/90 my-8 group-hover:text-white transition-colors duration-300'>
				{content}
			</p>

			<div className='flex flex-row'>
				<div className='relative'>
					<img src={img} alt={name} className='w-[48px] h-[48px] rounded-full border-2 border-cyan-400/30 group-hover:border-cyan-300/60 transition-all duration-300' />
					<div className='absolute inset-0 rounded-full bg-gradient-to-br from-cyan-400/20 to-blue-500/20 opacity-0 group-hover:opacity-100 transition-opacity duration-300' />
				</div>
				<div className='flex flex-col ml-4'>
					<h4 className='font-poppins font-semibold text-[18px] leading-[28px] text-white group-hover:text-cyan-300 transition-colors duration-300'>
						{name}
					</h4>
					<p className='font-poppins font-normal text-[14px] leading-[22px] text-white/60 group-hover:text-white/80 transition-colors duration-300'>
						{title}
					</p>
				</div>
			</div>
		</CardContent>
	</Card>
);

export default FeedbackCard;
