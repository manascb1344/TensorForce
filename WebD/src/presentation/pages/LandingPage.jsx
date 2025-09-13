import React from 'react';
import { ArrowHeader } from '../components/ArrowHeader.jsx';
import { ArrowHero } from '../components/ArrowHero.jsx';
import { ArrowMission } from '../components/ArrowMission.jsx';
import { ArrowFeatures } from '../components/ArrowFeatures.jsx';
import { ArrowHealthPlans } from '../components/ArrowHealthPlans.jsx';
import { ArrowCTA } from '../components/ArrowCTA.jsx';
import { ArrowFooter } from '../components/ArrowFooter.jsx';

/**
 * Landing page component - Arrow-inspired design
 * Clean, modern healthcare payments platform
 */
const LandingPage = () => {
	return (
		<div className='min-h-screen bg-white'>
			<ArrowHeader />
			<ArrowHero />
			<ArrowMission />
			<ArrowFeatures />
			<ArrowHealthPlans />
			<ArrowCTA />
			<ArrowFooter />
		</div>
	);
};

export default LandingPage;
