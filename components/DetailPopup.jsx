'use client';

import React, { memo } from 'react';

function hasBurialDetails(burial) {
   if (!burial) return false;
   return Boolean(String(burial.place || '').trim() || String(burial.map || '').trim());
}

function parseFatherFromAbout(aboutText) {
   if (!aboutText) return { father: null, about: aboutText };
   const re = /(?:^|\n)\s*Father\s*:\s*(.+?)\s*(?:\n|$)/i;
   const m = aboutText.match(re);
   if (!m) return { father: null, about: aboutText };
   const father = m[1].trim();
   const cleaned = aboutText.replace(re, '\n').replace(/^\s+|\s+$/g, '').trim();
   return { father, about: cleaned };
}

export const DetailPopup = memo(function DetailPopup({ data, onClose, rootRef, setSection, currentQasba, biographyMap }) {
   const showMotherForSelectedPerson = Boolean(data.motherName);
   const spouses = data.spouse
      ? Array.isArray(data.spouse) ? data.spouse : [data.spouse]
      : [];
   const hasMultipleSpouses = spouses.length > 1;

   // Look up biography slug by Supabase DB id (dbId)
   const biographySlug = biographyMap && data.dbId ? biographyMap[data.dbId] : null;

   return (
      <div className="detail-popup" onClick={(e) => e.stopPropagation()} style={{ top: '16px', right: '16px', left: 'auto' }}>
         <button className="popup-close" onClick={onClose}>&times;</button>
         <div className="popup-content">
            {/* Main person */}
            <div className="popup-section">
               <div className="person-header">
                  <span className="person-name">{data.name}</span>
                  <span className={`status-bubble ${data.alive ? 'alive' : 'deceased'}`}></span>
               </div>

               {data.dob && <p><strong>Born:</strong> {data.dob}</p>}
               {data.place && <p><strong>Birth place:</strong> {data.place}</p>}
               {showMotherForSelectedPerson && (
                  <p>
                     <strong>Mother:</strong>{' '}
                     <LinkedPersonName person={data.motherLink} name={data.motherName} currentQasba={currentQasba} setSection={setSection} />
                  </p>
               )}
               {!data.alive && data.dod && <p><strong>Died:</strong> {data.dod}</p>}
               {hasBurialDetails(data.burial) && (
                  <p>
                     <strong>Burial:</strong> {data.burial.place}
                     {data.burial.map && (
                        <> | <a href={data.burial.map} target="_blank" rel="noopener noreferrer">View on Map</a></>
                     )}
                  </p>
               )}
               {(() => {
                  const parsed = parseFatherFromAbout(data.about);
                  return parsed.about ? <p><strong>About:</strong> <span className="text-wrap">{parsed.about}</span></p> : null;
               })()}
               {biographySlug && (
                  <p style={{ marginTop: '8px' }}>
                     <a href={`/biographies/${biographySlug}`} target="_blank" rel="noopener noreferrer" style={{ color: '#667eea', fontWeight: 600, fontSize: '13px' }}>
                        📖 Read full biography →
                     </a>
                  </p>
               )}
            </div>

            {/* Spouse(s) */}
            {spouses.length > 0 && (
               <>
                  <div className="popup-divider"></div>
                  {spouses.map((spouse, idx) => (
                     <SpouseSection
                        key={spouse.dbId || spouse.id || idx}
                        spouse={spouse}
                        spouseNumber={hasMultipleSpouses ? idx + 1 : null}
                        setSection={setSection}
                        currentQasba={currentQasba}
                     />
                  ))}
               </>
            )}
            {hasMultipleSpouses && (
               <p className="spouse-order-disclaimer">
                  Spouse order is for display only; it does not reflect the sequence or dates of marriage.
               </p>
            )}
         </div>
      </div>
   );
});

function LinkedPersonName({ person, name, currentQasba, setSection }) {
   const targetQasba = person?.isInCurrentFamily && currentQasba
      ? currentQasba
      : person?.familyQasba;

   if (!person?.id || !targetQasba) return name;

   return (
      <button
         className="spouse-nav-btn"
         onClick={() => setSection?.(targetQasba, person.id)}
         title="Open this person in their family tree"
      >
         {name}
      </button>
   );
}

const SpouseSection = memo(function SpouseSection({ spouse, spouseNumber, setSection, currentQasba }) {
   const relation = spouse.gender === 'female' ? 'D/O' : 'S/O';
   const targetQasba = spouse.isInCurrentFamily && currentQasba
      ? currentQasba
      : spouse.familyQasba;
   const spouseHeading = spouseNumber
      ? `Spouse ${spouseNumber}: ${spouse.name}`
      : `Married to ${spouse.name}`;

   return (
      <div className="popup-section">
         <div className="person-header">
            {targetQasba && spouse.id ? (
               <button className="spouse-nav-btn" onClick={() => setSection?.(targetQasba, spouse.id)} title="Open spouse family tree">
                  {spouseHeading}
               </button>
            ) : (
               <span className="person-name">{spouseHeading}</span>
            )}
            <span className={`status-badge ${spouse.alive ? 'alive' : 'deceased'}`}></span>
         </div>

         {(spouse.displayBadge || spouse.familyName) && (
            <div className="family-pill spouse-family-pill">
               {spouse.displayBadge || spouse.familyName}
            </div>
         )}

         {(() => {
            const parsed = parseFatherFromAbout(spouse.about);
            const fatherToShow = spouse.fname || parsed.father;
            return fatherToShow ? <p><strong>{relation}</strong> {fatherToShow}</p> : null;
         })()}
         {spouse.motherName && (
            <p>
               <strong>Mother:</strong>{' '}
               <LinkedPersonName person={spouse.motherLink} name={spouse.motherName} currentQasba={currentQasba} setSection={setSection} />
            </p>
         )}
         {spouse.dob && <p><strong>Born:</strong> {spouse.dob}</p>}
         {spouse.place && <p><strong>Birth place:</strong> {spouse.place}</p>}
         {!spouse.alive && spouse.dod && <p><strong>Died:</strong> {spouse.dod}</p>}
         {hasBurialDetails(spouse.burial) && (
            <p>
               <strong>Burial:</strong> {spouse.burial.place}
               {spouse.burial.map && (
                  <> | <a href={spouse.burial.map} target="_blank" rel="noopener noreferrer">View on Map</a></>
               )}
            </p>
         )}
         {(() => {
            const parsed = parseFatherFromAbout(spouse.about);
            return parsed.about ? <p><strong>About:</strong> <span className="text-wrap">{parsed.about}</span></p> : null;
         })()}
      </div>
   );
});
