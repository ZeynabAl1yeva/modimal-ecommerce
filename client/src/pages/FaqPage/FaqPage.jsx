import { useState } from 'react';
import Breadcrumb from '../../components/Common/Breadcrumb/Breadcrumb';
import './FaqPage.css';

const FAQ_ITEMS = [
  {
    question: 'How Do I Contact Your Customer Service?',
    answer:
      'Our Modimal Customer Service Team Is Available Monday Through Friday, 9 Am - 5 Pm ET, Excluding Holidays. You Can Reach Us Via Email At Hello@Modimal.Com (Preferred And Our Fastest Response), Via Chat Using The Icon In The Right Bottom Corner Of Our Website, Or Via Voicemail At +1(929) 460-3208. We Will Make Sure To Get Back To You Within 24 Business Hours.',
  },
  {
    question: 'When Will My Order Ship?',
    answer:
      'Orders Are Processed Within 1-2 Business Days (Monday Through Friday, Excluding Holidays). Once Your Order Ships, You Will Receive A Confirmation Email With Your Tracking Number.',
  },
  {
    question: 'Can I Cancel Or Modify My Order?',
    answer:
      'We Process Orders Quickly, So Please Contact Us At Hello@Modimal.Com Within 2 Hours Of Placing Your Order If You Need To Make Changes Or Cancel. Once An Order Has Been Dispatched, It Can No Longer Be Modified.',
  },
  {
    question: 'What Are My Shipping Options?',
    answer:
      'We Offer Complimentary Standard Shipping (3-5 Business Days) On All Orders, As Well As Expedited Shipping (1-2 Business Days) At Checkout.',
  },
  {
    question: 'What Type Of Payment Methods Do You Offer?',
    answer:
      'We Accept All Major Credit And Debit Cards (Visa, Mastercard, American Express, Discover), Apple Pay, Google Pay, And PayPal.',
  },
  {
    question: 'Which Size Will Fit Me Best?',
    answer:
      'We Offer Product And Body Measurements On Each Of Our Products Pages, Just Click On "Size Guide" To Find Your Best Fit. Measuring Guides Are Included.',
  },
  {
    question: 'How Do I Take Care Of My Modimal Pieces?',
    answer:
      'We Recommend Machine Washing Cold On A Gentle Cycle Or Hand Washing With Mild Eco-Friendly Detergent, And Laying Flat Or Line Drying In The Shade To Preserve Natural Fibers.',
  },
  {
    question: 'Where And How Do You Manufacture Your Products?',
    answer:
      'Our Garments Are Ethically Produced In Small Batches By Audited, Family-Owned Ateliers And Certified Mills That Follow Strict Environmental And Fair-Labor Standards.',
  },
  {
    question: 'How Do You Find And Evaluate Your Suppliers?',
    answer:
      'Every Supplier Undergoes Third-Party Social And Environmental Audits (Such As OEKO-TEX®, GOTS, And Fair Wear) Before Onboarding And Is Reviewed Annually For Transparency And Quality.',
  },
  {
    question: 'How Do Your Suppliers Support Their Workers?',
    answer:
      'Our Partner Facilities Provide Living Wages, Safe And Healthy Working Environments, Healthcare Benefits, And Ongoing Skill-Development Programs For All Artisans.',
  },
];

const FaqPage = () => {
  const [openIndexes, setOpenIndexes] = useState([0, 5]);

  const toggleItem = (index) => {
    setOpenIndexes((prev) =>
      prev.includes(index) ? prev.filter((i) => i !== index) : [...prev, index]
    );
  };

  return (
    <main className="faq-page">
      <Breadcrumb items={[{ label: 'FAQs' }]} />

      <div className="faq-inner">
        <h1 className="faq-page-title">FAQs</h1>

        <div className="faq-list">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openIndexes.includes(idx);

            return (
              <div key={item.question} className="faq-item">
                <button
                  type="button"
                  className={`faq-question-btn ${isOpen ? 'is-open' : ''}`}
                  onClick={() => toggleItem(idx)}
                  aria-expanded={isOpen}
                >
                  <span>{item.question}</span>
                  <span className="faq-icon">{isOpen ? '−' : '+'}</span>
                </button>

                {isOpen && <p className="faq-answer">{item.answer}</p>}
              </div>
            );
          })}
        </div>
      </div>
    </main>
  );
};

export default FaqPage;