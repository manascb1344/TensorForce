import { logo } from '../../assets/index.js';
import {
	footerLinks,
	socialMedia,
} from '../../shared/constants/appConstants.js';
import { Card, CardContent } from '@/components/ui/card';
import { Separator } from '@/components/ui/separator';
import { Github, Twitter, Linkedin, Instagram, Mail } from 'lucide-react';

// Social media icon mapping
const socialIconMap = {
	github: Github,
	twitter: Twitter,
	linkedin: Linkedin,
	instagram: Instagram,
	mail: Mail,
};

const Footer = () => (
  <footer className='py-16 px-4 relative overflow-hidden bg-gradient-to-br from-slate-900 via-purple-900 to-slate-900'>
    {/* Background gradients */}
    <div className='absolute inset-0 bg-gradient-to-br from-cyan-500/5 via-transparent to-blue-600/5' />
    <div className='absolute top-0 right-0 w-96 h-96 bg-gradient-to-bl from-cyan-400/10 to-transparent rounded-full blur-3xl' />
    <div className='absolute bottom-0 left-0 w-96 h-96 bg-gradient-to-tr from-blue-500/10 to-transparent rounded-full blur-3xl' />
    
    <div className='max-w-7xl mx-auto relative z-10'>
      <div className='grid lg:grid-cols-4 md:grid-cols-2 gap-8 mb-12'>
        {/* Logo Section */}
        <div className='lg:col-span-1 space-y-6'>
          <img src={logo} alt='TensorForce' className='w-[220px] h-auto object-contain' />
          <p className='text-white/70 leading-relaxed max-w-sm'>
            The next generation payment method for your business and personal needs.
          </p>
        </div>

        {/* Footer Links */}
        {footerLinks.map((footerLink, index) => (
          <div key={`${footerLink.key}_${index}`} className='space-y-4'>
            <h4 className='font-semibold text-white text-lg'>
              {footerLink.title}
            </h4>
            <ul className='space-y-3'>
              {footerLink.links.map((link, linkIndex) => (
                <li key={`${linkIndex}_${link.name}`}>
                  <a
                    href={link.link}
                    className='text-white/60 hover:text-cyan-300 transition-colors duration-200 cursor-pointer'
                  >
                    {link.name}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>

      <Separator className='bg-white/10 mb-8' />

      {/* Bottom Section */}
      <div className='flex flex-col md:flex-row justify-between items-center space-y-4 md:space-y-0'>
        <p className='text-white/60 text-sm'>
          © 2025 TensorForce. All Rights Reserved
        </p>

        <div className='flex items-center space-x-6'>
          {socialMedia.map((social, index) => {
            const IconComponent = socialIconMap[social.id] || Mail;
            return (
              <a
                key={social.id}
                href={social.link}
                className='w-10 h-10 rounded-full bg-white/5 hover:bg-cyan-500/20 border border-white/10 hover:border-cyan-400/30 flex items-center justify-center transition-all duration-200 group'
              >
                <IconComponent className='w-5 h-5 text-white/60 group-hover:text-cyan-300 transition-colors duration-200' />
              </a>
            );
          })}
        </div>
      </div>
    </div>
  </footer>
);

export default Footer;
