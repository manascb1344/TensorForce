import styles from '../../style.js';
import Lottie from 'lottie-react';
import animationData from '../../assets/business-team.json';

const CTA = () => (
  <section className={`${styles.flexCenter} ${styles.marginY} ${styles.padding} glass-card elevated rounded-2xl relative overflow-hidden group hover:scale-105 transition-all duration-500 border border-white/10 hover:border-cyan-400/30`}>
    {/* Background gradients */}
    <div className='absolute inset-0 bg-gradient-to-r from-cyan-500/5 via-transparent to-blue-600/5 opacity-0 group-hover:opacity-100 transition-opacity duration-500' />
    <div className='absolute top-0 right-0 w-32 h-32 bg-gradient-to-bl from-cyan-400/20 to-transparent rounded-full blur-2xl' />
    <div className='absolute bottom-0 left-0 w-32 h-32 bg-gradient-to-tr from-blue-500/20 to-transparent rounded-full blur-2xl' />
    
    <div className='flex-1 flex flex-col relative z-10'>
      <h2 className={`${styles.heading2} animate-fade-in-up group-hover:text-cyan-300 transition-colors duration-300`}>
        Let's try our service <span className='text-gradient bg-gradient-to-r from-cyan-400 to-blue-400 bg-clip-text text-transparent'>now!</span>
      </h2>
      <p className={`${styles.paragraph} max-w-[520px] mt-5 text-white/80 group-hover:text-white/90 transition-colors duration-300 animate-fade-in-up animation-delay-200`}>
        Everything you need to accept card payments and grow your business anywhere on the planet.
      </p>
    </div>

    <div className={`${styles.flexCenter} sm:ml-10 ml-0 sm:mt-0 mt-10 relative z-10`}>
      <div className='relative'>
        <Lottie 
          animationData={animationData} 
          loop={true} 
          autoplay={true} 
          style={{ width: '200px', height: '200px' }} 
          className='animate-float'
        />
        <div className='absolute inset-0 bg-gradient-to-br from-cyan-400/20 to-blue-500/20 rounded-full blur-xl opacity-0 group-hover:opacity-100 transition-opacity duration-500' />
      </div>
    </div>
  </section>
);

export default CTA;
