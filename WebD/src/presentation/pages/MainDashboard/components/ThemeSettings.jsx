import React from 'react';
import { MdOutlineCancel } from 'react-icons/md';
import { BsCheck } from 'react-icons/bs';

import { themeColors } from '../data/dummy';
import { useTheme } from '../../../hooks/useTheme';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import { Label } from '@/components/ui/label';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

const ThemeSettings = () => {
	const { theme, setMode, setColor, toggleSettings } = useTheme();

	return (
		<div className='bg-half-transparent w-screen fixed nav-item top-0 right-0'>
			<Card className='float-right h-screen dark:text-gray-200 w-400'>
				<CardHeader className='flex flex-row items-center justify-between space-y-0 pb-2'>
					<CardTitle className='text-lg font-semibold'>Settings</CardTitle>
					<Button
						variant="ghost"
						size="icon"
						onClick={toggleSettings}
						className='text-2xl hover:drop-shadow-xl'
					>
						<MdOutlineCancel />
					</Button>
				</CardHeader>
				<CardContent className='space-y-6'>
					<div className='space-y-4'>
						<h3 className='font-semibold text-xl'>Theme Option</h3>
						<RadioGroup
							value={theme.mode}
							onValueChange={setMode}
							className='space-y-2'
						>
							<div className='flex items-center space-x-2'>
								<RadioGroupItem value='Light' id='light' />
								<Label htmlFor='light' className='text-md cursor-pointer'>
									Light
								</Label>
							</div>
							<div className='flex items-center space-x-2'>
								<RadioGroupItem value='Dark' id='dark' />
								<Label htmlFor='dark' className='text-md cursor-pointer'>
									Dark
								</Label>
							</div>
						</RadioGroup>
					</div>
					<div className='space-y-4'>
						<h3 className='font-semibold text-xl'>Theme Colors</h3>
						<div className='flex gap-3'>
							<TooltipProvider>
								{themeColors.map((item, index) => (
									<Tooltip key={index}>
										<TooltipTrigger asChild>
											<Button
												variant="ghost"
												size="icon"
												className='h-10 w-10 rounded-full cursor-pointer p-0'
												style={{ backgroundColor: item.color }}
												onClick={() => setColor(item.color)}
											>
												<BsCheck
													className={`text-2xl text-white ${
														item.color === theme.color ? 'block' : 'hidden'
													}`}
												/>
											</Button>
										</TooltipTrigger>
										<TooltipContent>
											<p>{item.name}</p>
										</TooltipContent>
									</Tooltip>
								))}
							</TooltipProvider>
						</div>
					</div>
				</CardContent>
			</Card>
		</div>
	);
};

export default ThemeSettings;
