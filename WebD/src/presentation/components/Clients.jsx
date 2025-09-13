import { clients } from '../../shared/constants/appConstants.js';
import { Card, CardContent } from '@/components/ui/card';

const Clients = () => (
  <section className='py-12 px-4'>
    <div className='max-w-7xl mx-auto'>
      <Card className='bg-gradient-to-br from-white/5 to-white/10 backdrop-blur-sm border-white/20'>
        <CardContent className='p-8'>
          <div className='flex flex-wrap justify-center items-center gap-8'>
            {clients.map(client => (
              <div
                key={client.id}
                className='flex-1 flex justify-center items-center sm:min-w-[192px] min-w-[120px] opacity-70 hover:opacity-100 transition-all duration-300 hover:scale-110'
              >
                <img 
                  src={client.logo} 
                  alt='client' 
                  className='sm:w-[160px] w-[110px] object-contain filter brightness-0 invert' 
                />
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  </section>
);

export default Clients;
