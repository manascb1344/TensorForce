import { features } from '../../shared/constants/appConstants.js';
import styles, { layout } from '../../style.js';
import Button from './Button';
import { star, shield, send } from '../../assets/index.js';

// Icon mapping
const iconMap = {
	star,
	shield,
	send,
};

const FeatureCard = ({ icon, title, content, index }) => (
	<div
		className={`flex flex-row p-6 rounded-[20px] ${
			index !== features.length - 1 ? 'mb-6' : 'mb-0'
		} feature-card glass-card elevated hover:scale-105 transition-all duration-300 hover:shadow-2xl hover:shadow-cyan-500/20 group`}
	>
		<div
			className={`w-[64px] h-[64px] rounded-full ${styles.flexCenter} bg-gradient-to-br from-cyan-500/20 to-blue-600/20 border border-cyan-400/30 group-hover:from-cyan-400/30 group-hover:to-blue-500/30 group-hover:border-cyan-300/50 transition-all duration-300`}
		>
			<img src={iconMap[icon]} alt='icon' className='w-[50%] h-[50%] object-contain group-hover:scale-110 transition-transform duration-300' />
		</div>
		<div className='flex-1 flex flex-col ml-3'>
			<h4 className='font-poppins font-semibold text-white text-[18px] leading-[23px] group-hover:text-cyan-300 transition-colors duration-300'>
				{title}
			</h4>
			<p className='font-poppins font-normal text-white/70 text-[16px] leading-[24px] mb-1 group-hover:text-white/90 transition-colors duration-300'>
				{content}
			</p>
		</div>
	</div>
);

const Business = () => {
	return (
		<section id='features' className={layout.section}>
			<div className={layout.sectionInfo}>
				<h2 className={styles.heading2}>
					You make the trades, <br className='sm:block hidden' />
					we'll handle the data.
				</h2>
				<p className={`${styles.paragraph} max-w-[470px] mt-5`}>
					With the right trading platform, you can improve your financial
					portfolio by making informed decisions, earning profits, and saving on
					transaction fees.
				</p>
			</div>

			<div className={`${layout.sectionImg} flex-col`}>
				{features.map((feature, index) => (
					<FeatureCard key={feature.id} {...feature} index={index} />
				))}
			</div>
		</section>
	);
};

export default Business;
