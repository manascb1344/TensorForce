import Lottie from 'lottie-react';
import animationData from '../../assets/business-team.json';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ArrowRight, Sparkles } from 'lucide-react';

const CTA = () => (
  <section className='py-20 px-4'>
    <Card className='relative overflow-hidden group hover:scale-105 transition-all duration-500 border border-white/10 hover:border-cyan-400/30 bg-gradient-to-br from-white/5 to-white/10 backdrop-blur-sm'>
      {/* Background gradients */}
      <div className='absolute inset-0 bg-gradient-to-r from-cyan-500/5 via-transparent to-blue-600/5 opacity-0 group-hover:opacity-100 transition-opacity duration-500' />
      <div className='absolute top-0 right-0 w-32 h-32 bg-gradient-to-bl from-cyan-400/20 to-transparent rounded-full blur-2xl' />
      <div className='absolute bottom-0 left-0 w-32 h-32 bg-gradient-to-tr from-blue-500/20 to-transparent rounded-full blur-2xl' />
      
      <CardContent className='p-12'>
        <div className='flex flex-col lg:flex-row items-center justify-between gap-12'>
          <div className='flex-1 space-y-6'>
            <h2 className='text-4xl md:text-5xl lg:text-6xl font-bold text-white leading-tight group-hover:text-cyan-300 transition-colors duration-300'>
              Let's try our service{' '}
              <span className='bg-gradient-to-r from-cyan-400 via-blue-400 to-purple-400 bg-clip-text text-transparent'>
                now!
              </span>
            </h2>
            <p className='text-lg text-white/80 group-hover:text-white/90 transition-colors duration-300 max-w-2xl leading-relaxed'>
              Everything you need to accept card payments and grow your business anywhere on the planet.
            </p>
            <div className='flex flex-col sm:flex-row gap-4'>
              <Button 
                size="lg" 
                className='bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-600 hover:to-blue-700 text-white px-8 py-4 text-lg font-semibold'
              >
                Get Started
                <ArrowRight className='ml-2 w-5 h-5' />
              </Button>
              <Button 
                variant="outline" 
                size="lg" 
                className='border-white/20 text-white hover:bg-white/10 px-8 py-4 text-lg'
              >
                <Sparkles className='mr-2 w-5 h-5' />
                Learn More
              </Button>
            </div>
          </div>

          <div className='flex-shrink-0 relative'>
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
        </div>
      </CardContent>
    </Card>
  </section>
);

export default CTA;
