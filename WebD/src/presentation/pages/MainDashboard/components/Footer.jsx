import React from 'react';
import { Card, CardContent } from '@/components/ui/card';

const Footer = () => (
	<Card className='mt-24'>
		<CardContent className="p-0">
			<p className='dark:text-gray-200 text-gray-700 text-center m-20'>
				© 2024 All rights reserved by tensorforce.com
			</p>
		</CardContent>
	</Card>
);

export default Footer;
