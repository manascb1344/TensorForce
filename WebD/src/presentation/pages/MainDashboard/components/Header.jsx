import React from 'react';
import { Card, CardContent, CardHeader } from '@/components/ui/card';

const Header = ({ category, title }) => (
	<Card className='mb-10'>
		<CardHeader className="pb-2">
			<p className='text-lg text-gray-400'>{category}</p>
		</CardHeader>
		<CardContent className="pt-0">
			<p className='text-3xl font-extrabold tracking-tight text-gray-200'>
				{title}
			</p>
		</CardContent>
	</Card>
);

export default Header;
