'use client';

import './home.css';
import { useRouter } from 'next/navigation';
import Image from 'next/image';
import GlobalSearchBox from '@/components/GlobalSearchBox';
import { useMenu } from '@/context/MenuContext';

export default function Home() {
   const router = useRouter();
   const { openMenu, openShajraMenu } = useMenu();
   return (
      <div className="home-container">
         {/* Hero Section */}
         <section className="hero">
            <div className="hero-content">
               <div className="hero-title-wrap">
                  <Image
                     src="/Logo.jpeg"
                     alt="Bazm-e-Ansaab Logo"
                     width={150}
                     height={150}
                     className="hero-logo"
                     priority
                  />
                  <h1>
                     Bazm-e-Ansaab |
                     <span className="urdu-title"> بزمِ انساب</span>
                  </h1>
               </div>
               <p className="subtitle">Preserving Family Lineages, Heritage, and History</p>
               <p className="tagline">Connecting generations through history, spirituality, and heritage</p>
            </div>
         </section>

         {/* Global Search Box */}
         <GlobalSearchBox />

         {/* Purpose Section */}
         <section className="section purpose-section">
            <h2>Our Mission</h2>
            <div className="cards-grid">
               <div className="card">
                  <div className="card-icon">📚</div>
                  <h3>Preserve History</h3>
                  <p>
                     Document family histories, community traditions, and the lives of notable
                     scholars and spiritual figures for generations to come.
                  </p>
               </div>
               <div className="card">
                  <div className="card-icon">🌳</div>
                  <h3>Genealogy Exploration</h3>
                  <p>
                     Explore family lineages and understand the histories and connections that
                     shape families and communities.
                  </p>
               </div>
               <div className="card">
                  <div className="card-icon">💭</div>
                  <h3>Spiritual Connection</h3>
                  <p>
                     Keep the feelings, wisdom, and spiritual influence of our ancestors alive
                     in our hearts and minds.
                  </p>
               </div>
            </div>
         </section>

         {/* Current Focus Section */}
         <section className="section focus-section">
            <h2>Current Focus</h2>
            <div className="focus-content">
               <div className="focus-text">
                  <h3>A Growing Record of Family Heritage</h3>
                  <p>
                     Bazm-e-Ansaab is building a carefully sourced archive of family lineages and
                     local histories. Its beginnings are rooted in records and traditions close to
                     the project, while its scope reaches families and communities from diverse backgrounds.
                  </p>
                  <p>
                     Entries draw on genealogical manuscripts, published family histories, archival
                     material, scholarly works, and community knowledge. By preserving both well-documented
                     lineages and histories that might otherwise be lost, the archive will continue to grow
                     as sources are reviewed and families share their records.
                  </p>
               </div>
            </div>
         </section>

         {/* Future Plans Section */}
         <section className="section future-section">
            <h2>What&apos;s Coming Next</h2>
            <div className="timeline">
               <div className="timeline-item">
                  <div className="timeline-dot"></div>
                  <div className="timeline-content">
                     <h3>Expanding Genealogies</h3>
                     <p>
                        We will continue adding family genealogies and local histories from Bihar
                        and beyond, building a more comprehensive digital archive.
                     </p>
                  </div>
               </div>
               <div className="timeline-item">
                  <div className="timeline-dot"></div>
                  <div className="timeline-content">
                     <h3>Digital Library</h3>
                     <p>
                        A collection of genealogical works, regional histories, and other historical
                        texts—many not yet transcribed or easily accessible—will be available here.
                     </p>
                  </div>
               </div>
               <div className="timeline-item">
                  <div className="timeline-dot"></div>
                  <div className="timeline-content">
                     <h3>Qabristan (Sacred Sites) Mapping</h3>
                     <p>
                        Explore sacred sites associated with scholars, community figures, and Sufi saints,
                        and learn about their historical and spiritual significance.
                     </p>
                  </div>
               </div>
            </div>
         </section>

         {/* Features Section */}
         <section className="section features-section">
            <h2>Available Features</h2>
            <div className="features-grid">
               <div className="feature-item feature-item--link" onClick={openShajraMenu}>
                  <span className="feature-icon">🔍</span>
                  <h4>Interactive Family Trees</h4>
                  <p>Explore detailed genealogies with zoom, pan, and node information.</p>
               </div>
               <div className="feature-item feature-item--link" onClick={openMenu}>
                  <span className="feature-icon">🗺️</span>
                  <h4>Sacred Sites</h4>
                  <p>View and locate sacred burial sites of our Sufi saints.</p>
               </div>
               <div className="feature-item feature-item--link" onClick={() => router.push('/biographies/view-all')}>
                  <span className="feature-icon">📖</span>
                  <h4>Historical Records</h4>
                  <p>Access detailed biographical information and historical context.</p>
               </div>
               <div className="feature-item feature-item--link" onClick={openShajraMenu}>
                  <span className="feature-icon">👥</span>
                  <h4>Community Heritage</h4>
                  <p>Discover connections across families and communities.</p>
               </div>
            </div>
         </section>

         {/* Call to Action Section */}
         <section className="section cta-section">
            <h2>Explore the Content</h2>
            <p>
               Select an option from the left menu to begin your journey through the genealogies,
               biographies, and historical heritage of our ancestors.
            </p>
            <p className="cta-hint">
               💡 <em>Use the side menu to explore family lineages, biographies, and shared heritage.</em>
            </p>
         </section>

         {/* Footer Section */}
         <section className="section footer-section">
            <p className="footer-text">
               Built to preserve family histories, genealogies, and cultural heritage for future generations.
            </p>
            <p className="footer-credit">
               Developed by <strong>Saad Ahmad Mirani</strong>
            </p>
         </section>
      </div>
   );
}
