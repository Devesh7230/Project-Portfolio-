import {useEffect, useRef, useState} from 'react';
import {ArrowLeft, ArrowRight} from 'lucide-react';

import aadil from '../assets/developer-vectors/Aadil.png';
import devesh from '../assets/developer-vectors/Devesh.png';
import rajnish from '../assets/developer-vectors/Rajnish.png';

const SLIDES = [
  {
    src: aadil,
    name: 'Aadil',
    bg: '#F4845F',
    centerScale: 1.24,
    profile: {
      title: 'FRONTEND DEVELOPER',
      paragraphs: [
        'Building modern, responsive, and user-friendly web experiences.',
        'From creative designs to interactive websites, I turn ideas into seamless digital experiences with clean code and smooth animations.',
        'Always learning. Always creating. Always improving.',
      ],
      skills: ['HTML5', 'CSS3', 'JavaScript', 'React.js', 'Next.js', 'Tailwind CSS', 'WordPress', 'Shopify'],
    },
  },
  {
    src: devesh,
    name: 'Devesh',
    bg: '#2563B8',
    centerScale: 1.22,
    centerDrop: 10,
    profile: {
      title: 'AI & BACKEND DEVELOPER',
      paragraphs: [
        'Building intelligent applications and scalable backend systems.',
        'From AI-powered experiments to real-world SaaS products, I turn ideas into working software.',
        'Always learning. Always building. Always improving.',
      ],
      skills: ['Laravel', 'Node.js', 'React', 'TypeScript', 'Python', 'AI / ML'],
    },
  },
  {src: rajnish, name: 'Rajnish', bg: '#E882B4'},
];

const GRAIN_DATA_URI = `url("data:image/svg+xml,%3Csvg viewBox='0 0 200 200' xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='4' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)' opacity='0.08'/%3E%3C/svg%3E")`;

const TRANSITION =
  'transform 650ms cubic-bezier(0.4,0,0.2,1), filter 650ms cubic-bezier(0.4,0,0.2,1), opacity 650ms cubic-bezier(0.4,0,0.2,1), left 650ms cubic-bezier(0.4,0,0.2,1), height 650ms cubic-bezier(0.4,0,0.2,1), bottom 650ms cubic-bezier(0.4,0,0.2,1)';

export default function DeveloperTab() {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isAnimating, setIsAnimating] = useState(false);
  const [isMobile, setIsMobile] = useState(() => (typeof window !== 'undefined' ? window.innerWidth < 640 : false));
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    window.scrollTo(0, 0);

    for (const item of SLIDES) {
      const img = new Image();
      img.src = item.src;
    }

    const handleResize = () => {
      setIsMobile(window.innerWidth < 640);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const navigate = (direction: 'next' | 'prev') => {
    if (isAnimating) return;
    setIsAnimating(true);
    const step = direction === 'next' ? 1 : -1;
    setActiveIndex((prev) => (prev + step + SLIDES.length) % SLIDES.length);
    timerRef.current = window.setTimeout(() => {
      setIsAnimating(false);
      timerRef.current = null;
    }, 650);
  };

  const activeSlide = SLIDES[activeIndex];
  const left = (activeIndex + SLIDES.length - 1) % SLIDES.length;

  const getRoleStyle = (idx: number): React.CSSProperties => {
    const base: React.CSSProperties = {
      position: 'absolute',
      aspectRatio: '0.6 / 1',
      transition: TRANSITION,
      willChange: 'transform, filter, opacity',
    };

    if (idx === activeIndex) {
      const {centerScale, centerDrop = 0} = SLIDES[idx];
      const scale = centerScale ?? (isMobile ? 1.25 : 1.68);
      return {
        ...base,
        transform: `translateX(-50%) scale(${scale})`,
        filter: 'blur(0px)',
        opacity: 1,
        zIndex: 20,
        left: '50%',
        height: isMobile ? '60%' : '92%',
        bottom: isMobile ? `${22 - centerDrop / 2}%` : `${-centerDrop}%`,
      };
    }

    const sideOffset = isMobile ? 30 : 20;
    return {
      ...base,
      transform: 'translateX(-50%) scale(1)',
      filter: 'blur(2px)',
      opacity: 0.85,
      zIndex: 10,
      left: `${50 + (idx === left ? -sideOffset : sideOffset)}%`,
      height: isMobile ? '16%' : '28%',
      bottom: isMobile ? '32%' : '12%',
    };
  };

  return (
    <div
      className="relative w-full overflow-hidden"
      style={{
        backgroundColor: activeSlide.bg,
        transition: 'background-color 650ms cubic-bezier(0.4,0,0.2,1)',
        fontFamily: "'Inter', sans-serif",
      }}
    >
      <div className="relative w-full" style={{height: '100vh', overflow: 'hidden'}}>
        {/* 1. Grain overlay */}
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            zIndex: 50,
            backgroundImage: GRAIN_DATA_URI,
            backgroundSize: '200px 200px',
            backgroundRepeat: 'repeat',
            opacity: 0.4,
          }}
        />

        {/* Large title behind the active portrait */}
        <div
          className="absolute inset-x-0 flex items-center justify-center pointer-events-none select-none"
          style={{
            zIndex: 2,
            top: '18%',
            fontFamily: "'Anton', sans-serif",
            fontSize: activeSlide.profile ? 'min(22vw, 380px)' : 'clamp(90px, 28vw, 380px)',
            fontWeight: 900,
            color: '#ffffff',
            opacity: 1,
            lineHeight: 1,
            textTransform: 'uppercase',
            letterSpacing: activeSlide.profile ? '0.055em' : '-0.02em',
            whiteSpace: 'nowrap',
          }}
        >
          {activeSlide.profile ? activeSlide.name.toUpperCase() : '3D SHAPE'}
        </div>

        {/* 4. Carousel */}
        <div className="absolute inset-0" style={{zIndex: 3}}>
          {SLIDES.map((slide, idx) => (
            <div key={slide.name} style={getRoleStyle(idx)}>
              <img
                src={slide.src}
                alt={slide.name}
                draggable={false}
                style={{
                  width: '100%',
                  height: '100%',
                  objectFit: 'contain',
                  objectPosition: 'bottom center',
                }}
              />
            </div>
          ))}
        </div>

        {/* 5. Bottom-left text + nav buttons */}
        <div
          className={`absolute left-4 max-w-[calc(100%-2rem)] sm:bottom-20 sm:left-24 sm:max-w-[320px] ${activeSlide.profile ? 'bottom-24' : 'bottom-6'}`}
          style={{
            zIndex: 60,
          }}
        >
          <p
            className="mb-2 sm:mb-3 text-base sm:text-[22px] font-bold uppercase tracking-widest text-white"
            style={{
              opacity: 0.95,
              letterSpacing: '0.02em',
            }}
          >
            {activeSlide.profile?.title ?? 'TOONHUB FIGURINES'}
          </p>
          {activeSlide.profile ? (
            <div className="mb-4 space-y-2 text-xs leading-relaxed text-white sm:mb-5 sm:text-sm">
              {activeSlide.profile.paragraphs.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </div>
          ) : (
            <p
              className="hidden sm:block text-xs sm:text-sm text-white mb-4 sm:mb-5"
              style={{
                opacity: 0.85,
                lineHeight: 1.6,
              }}
            >
              The artwork is stunning, shipped fully prepared. The finish is a vision, the 3D craft is flawless. Many
              thanks! Wishing you the win. Order now.
            </p>
          )}
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => navigate('prev')}
              aria-label="Previous developer"
              className="toonhub-nav-btn w-12 h-12 sm:w-16 sm:h-16 rounded-full flex items-center justify-center bg-transparent border-2 border-white text-white cursor-pointer"
            >
              <ArrowLeft size={26} strokeWidth={2.25} />
            </button>
            <button
              type="button"
              onClick={() => navigate('next')}
              aria-label="Next developer"
              className="toonhub-nav-btn w-12 h-12 sm:w-16 sm:h-16 rounded-full flex items-center justify-center bg-transparent border-2 border-white text-white cursor-pointer"
            >
              <ArrowRight size={26} strokeWidth={2.25} />
            </button>
          </div>
        </div>

        {activeSlide.profile && (
          <ul
            aria-label={`${activeSlide.name}'s skills`}
            className="absolute inset-x-4 bottom-3 z-[60] flex flex-wrap justify-center gap-2 sm:bottom-6"
          >
            {activeSlide.profile.skills.map((skill) => (
              <li
                key={skill}
                className="rounded-full border border-white/35 bg-white/15 px-3 py-1.5 text-xs font-medium text-white shadow-sm backdrop-blur-md sm:px-4 sm:py-2 sm:text-sm"
              >
                {skill}
              </li>
            ))}
          </ul>
        )}

        {/* 6. Bottom-right link "DISCOVER IT" */}
        <div
          className={`absolute right-4 sm:bottom-20 sm:right-10 ${activeSlide.profile ? 'bottom-24' : 'bottom-6'}`}
          style={{zIndex: 60}}
        >
          <a
            href="#discover"
            onClick={(e) => {
              e.preventDefault();
              navigate('next');
            }}
            className="toonhub-discover-link flex items-center gap-2 text-white no-underline uppercase"
            style={{
              fontFamily: "'Anton', sans-serif",
              fontSize: 'clamp(20px, 4vw, 56px)',
              fontWeight: 400,
              letterSpacing: '-0.02em',
              lineHeight: 1,
            }}
          >
            <span>DISCOVER IT</span>
            <ArrowRight className="w-5 h-5 sm:w-8 sm:h-8" strokeWidth={2.25} />
          </a>
        </div>
      </div>
    </div>
  );
}
