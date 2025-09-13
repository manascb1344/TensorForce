import styles, { layout } from '../../style.js';
import Lottie from 'lottie-react';
import animationData from '../../assets/Cb7PYb6sBk.json';
import Button from './Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';

const CardDeal = () => (
    <section className={layout.section}>
        <div className={layout.sectionInfo}>
			<h2 className={styles.heading2}>
				Find a better card deal <br className='sm:block hidden' /> in few easy
				steps.
			</h2>
			<p className={`${styles.paragraph} max-w-[470px] mt-5`}>
				Arcu tortor, purus in mattis at sed integer faucibus. Aliquet quis
				aliquet eget mauris tortor.ç Aliquet ultrices ac, ametau.
			</p>
            <div className='mt-8'>
                <Button label='Get Started' variant='primary' size='md' />
            </div>
		</div>

        <div className={layout.sectionImg}>
			<Card className="relative overflow-hidden">
				<CardContent className="p-0">
					<Lottie
						animationData={animationData}
						loop={true}
						autoplay={true}
						style={{ width: '100%', height: '100%' }}
					/>
				</CardContent>
			</Card>
            {/* subtle glow start */}
            <div className='absolute z-[0] w-[30%] h-[30%] right-10 bottom-10 blue__gradient' />
            {/* subtle glow end */}
		</div>
	</section>
);

export default CardDeal;
