import { feedback } from '../../shared/constants/appConstants.js';
import styles from '../../style.js';
import FeedbackCard from './FeedbackCard';

const Testimonials = () => (
	<section
		id='clients'
		className={`${styles.paddingY} ${styles.flexCenter} flex-col relative overflow-hidden`}
	>
		{/* Enhanced background gradients */}
		<div className='absolute z-[0] w-[60%] h-[60%] -right-[50%] rounded-full bg-gradient-to-l from-cyan-500/20 to-blue-600/20 blur-3xl' />
		<div className='absolute z-[0] w-[40%] h-[40%] -left-[30%] top-1/2 rounded-full bg-gradient-to-r from-purple-500/10 to-pink-500/10 blur-3xl' />

		<div className='w-full flex text-center justify-center items-center md:flex-row flex-col sm:mb-16 mb-6 relative z-[1]'>
			<h1 className={`${styles.heading2} animate-fade-in-up`}>
				What people are <span className='text-gradient bg-gradient-to-r from-cyan-400 to-blue-400 bg-clip-text text-transparent'>saying</span> about us
			</h1>
		</div>

		<div className='flex flex-wrap sm:justify-start justify-center w-full feedback-container relative z-[1] gap-6'>
			{feedback.map((card, index) => (
				<div key={card.id} className={`animate-fade-in-up animation-delay-${(index + 1) * 200}`}>
					<FeedbackCard {...card} />
				</div>
			))}
		</div>
	</section>
);

export default Testimonials;
