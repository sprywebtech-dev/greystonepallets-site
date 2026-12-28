export interface Field {
  name: string; label: string; type?: 'text' | 'email' | 'tel' | 'date' | 'textarea' | 'select' | 'checks' | 'radio' | 'consent';
  required?: boolean; span?: 3 | 4 | 6 | 12; placeholder?: string; showLabel?: boolean; autocomplete?: string; options?: string[];
  /** Heading and text shown above this field (used by the job application). */
  section?: string; group?: string; intro?: string[];
}
export interface FormDef { name: string; button: string; success: string; fields: Field[] }

const PALLETS = ['Other/Custom', 'DRL4845', 'GM.4845.SB0', 'GS MVP 48X40 Picture Frame or 3 Runner', 'GS.110120.6R0', 'GS.110120.6R3', 'GS.37.32.3R0', 'GS.37.32.3R3', 'GS.37.37.6R0', 'GS.37.37.6R4', 'GS.40.32.3R0', 'GS.4032.3R3.SLD', 'GS.4430.KEG.STND', 'GS.48.40.2ROD.VALVE', 'GS.48.40.6R1', 'GS.4840.6R0', 'GS.4840.6R3.LLD', 'GS.4840.6R5.SHD', 'GS.4840.FD.NEST.6R', 'Mid Duty 48x40 3 Runner', 'R.4845.6R', 'SA Nestable', 'SA.4545.8R.ASM', 'SA.4545.NST', 'SA.48.40.NST.3RUNNER', 'SPL.4845.6R'];
const contact: Field[] = [
  { name: 'name', label: 'Name', placeholder: 'Name', required: true, span: 6, autocomplete: 'name' },
  { name: 'email', label: 'Email', type: 'email', placeholder: 'Email', required: true, span: 6, autocomplete: 'email' },
  { name: 'message', label: 'Message', type: 'textarea', placeholder: 'Message...', required: true },
];
const school = (key: string, group: string, name: string): Field[] => [
  { name: `${key}_name`, label: name, showLabel: true, group, section: key === 'school' ? 'Education' : undefined, span: 6 },
  { name: `${key}_years`, label: 'Number of Years Completed:', showLabel: true, span: 6 },
  { name: `${key}_diploma`, label: 'Diploma, Degree, or Certificate:', showLabel: true, span: 6 },
  { name: `${key}_subjects`, label: 'Subjects Studied:', showLabel: true, span: 6 },
];
const reference = (n: number): Field[] => [
  { name: `ref${n}_name`, label: 'Name:', showLabel: true, group: `References #${n}`, section: n === 1 ? 'References' : undefined, span: 4 },
  { name: `ref${n}_address`, label: 'Address:', showLabel: true, span: 4 },
  { name: `ref${n}_phone`, label: 'Phone:', type: 'tel', showLabel: true, span: 4 },
];

/** One definition per form, used by Form.astro and by the form handler (src/pages/forms/submit.ts). */
export const FORMS = {
  contact: { name: 'Contact Us Form', button: 'Send', success: 'Thank you for your message. We will get in touch with you shortly.', fields: contact.map((f) => ({ ...f, span: 12 as const })) },
  footer: { name: 'Footer Form', button: 'Send', success: 'Thank you for your message. We will get in touch with you shortly.', fields: contact },
  quote: {
    name: 'Quote Popup Form', button: 'Request Quote', success: 'Thank you for your request. We will get in touch with you shortly.',
    fields: [
      { name: 'first_name', label: 'First Name', placeholder: 'First Name', required: true, span: 6, autocomplete: 'given-name' },
      { name: 'last_name', label: 'Last Name', placeholder: 'Last Name', required: true, span: 6, autocomplete: 'family-name' },
      { name: 'email', label: 'Email', type: 'email', placeholder: 'Email Address', required: true, autocomplete: 'email' },
      { name: 'phone', label: 'Phone/Mobile', type: 'tel', placeholder: 'Phone/Mobile', required: true, span: 6, autocomplete: 'tel' },
      { name: 'company', label: 'Company', placeholder: 'Company', span: 6, autocomplete: 'organization' },
      { name: 'needed_by', label: 'When are the pallets needed?', type: 'date', showLabel: true, span: 6 },
      { name: 'pallet_type', label: 'Pallet Type?', type: 'select', showLabel: true, span: 6, options: ['Rackable Pallets', 'Stackable Pallets', 'Nestable Pallets', 'Export Pallets', 'Not Sure'] },
      { name: 'pallet_size', label: 'Select Pallet Size', type: 'checks', showLabel: true, options: PALLETS },
      { name: 'load_weight', label: 'Load Weight', type: 'select', showLabel: true, span: 6, options: ['500', '1500', '2800', '3500', 'Not Sure / Other'] },
      { name: 'quantity', label: 'Quantity', showLabel: true, span: 6 },
      { name: 'requirements', label: 'Special Requirements? (temperatures, conveyable, chemicals, other)', type: 'textarea', showLabel: true },
    ],
  },
  newsletter: {
    name: 'Press Release Signup Form', button: 'Sign Me Up', success: 'Almost done! Please check your email and click the link to confirm.',
    fields: [
      { name: 'first_name', label: 'First Name', placeholder: 'First Name', required: true, autocomplete: 'given-name' },
      { name: 'email', label: 'Email Address', type: 'email', placeholder: 'Email Address', required: true, autocomplete: 'email' },
    ],
  },
  jobs: {
    name: 'Job Application Form', button: 'Submit', success: 'Thank you. Your application has been received.',
    fields: [
      { name: 'position', label: 'Job Applying For:', required: true, showLabel: true, group: 'Job Application' },
      { name: 'seeking', label: 'Are you seeking:', type: 'radio', required: true, showLabel: true, span: 6, options: ['Full Time', 'Part Time', 'Temporary'] },
      { name: 'start_date', label: 'When could you start work?', type: 'date', required: true, showLabel: true, span: 6 },
      { name: 'first_name', label: 'First', required: true, showLabel: true, span: 4, autocomplete: 'given-name' },
      { name: 'middle_name', label: 'Middle', required: true, showLabel: true, span: 4, autocomplete: 'additional-name' },
      { name: 'last_name', label: 'Last', required: true, showLabel: true, span: 4, autocomplete: 'family-name' },
      { name: 'email', label: 'Email', type: 'email', required: true, showLabel: true, span: 6, autocomplete: 'email' },
      { name: 'phone', label: 'Phone', type: 'tel', required: true, showLabel: true, span: 6, autocomplete: 'tel' },
      { name: 'address_1', label: 'Address Line 1', showLabel: true, group: 'Address', span: 6, autocomplete: 'address-line1' },
      { name: 'address_2', label: 'Address Line 2', showLabel: true, span: 6, autocomplete: 'address-line2' },
      { name: 'city', label: 'City', showLabel: true, span: 3, autocomplete: 'address-level2' },
      { name: 'state', label: 'State', showLabel: true, span: 3, autocomplete: 'address-level1' },
      { name: 'zip', label: 'Zip', showLabel: true, span: 3, autocomplete: 'postal-code' },
      { name: 'country', label: 'Country', showLabel: true, span: 3, autocomplete: 'country-name' },
      { name: 'eligible', label: 'If hired, can you furnish proof you are eligible to work in the U.S.?', type: 'radio', required: true, showLabel: true, span: 6, options: ['Yes', 'No'] },
      { name: 'adult', label: 'Are you 18 years of age or older?', type: 'radio', required: true, showLabel: true, span: 6, options: ['Yes', 'No'] },
      ...school('school', 'High School or GED', 'High School or GED (name):'), ...school('college', 'College or University', 'College or University Name:'), ...school('vocational', 'Vocational or Technical', 'Vocational or Technical School (name):'),
      { name: 'skills', label: 'What skills or additional training do you have that relate to the job for which you are applying?', type: 'textarea', showLabel: true, group: 'Skills' },
      { name: 'machines', label: 'What machines or equipment can you operate that relate to the job for which you are applying?', type: 'textarea', showLabel: true },
      ...reference(1), ...reference(2), ...reference(3),
      { name: 'consent', label: 'By typing my full name below, I am indicating that I have read, understand, and consent to these statements.', type: 'consent', required: true, options: ['Yes'], group: 'PLEASE READ EACH STATEMENT CAREFULLY BEFORE SIGNING', intro: [
        'I certify that all information provided in this employment application is true and complete. I understand that any false information or omission may disqualify me from further consideration for employment and may result in my dismissal if discovered at a later date.',
        'I authorize the investigation of any or all statements contained in this application. I also authorize, whether listed or not, any person, school, current employer, past employers and organizations to provide relevant information and opinions that may be useful in making a hiring decision. I release such persons and organizations from any legal liability in making such statements. I understand I may be required to successfully pass a drug screening examination. I hereby consent to a pre- and/or post-employment drug screen as a condition of employment, if required.',
        'I understand that if I am extended an offer of employment it may be conditioned upon my successfully passing a complete pre employment physical examination. I consent to the release of any or all medical information as may be deemed necessary to judge my capability to do the work for which I am applying.',
        'I UNDERSTAND THAT THIS APPLICATION, VERBAL STATEMENTS BY MANAGEMENT, OR SUBSEQUENT EMPLOYMENT DOES NOT CREATE AN EXPRESS OR IMPLIED CONTRACT OF EMPLOYMENT NOR GUARANTEE EMPLOYMENT FOR ANY DEFINITE PERIOD OF TIME. ONLY THE PRESIDENT OF THE ORGANIZATION HAS THE AUTHORITY TO ENTER INTO AN AGREEMENT OF EMPLOYMENT FOR ANY SPECIFIED PERIOD AND SUCH AGREEMENT MUST BE IN WRITING, SIGNED BY THE PRESIDENT AND THE EMPLOYEE. IF EMPLOYED, I UNDERSTAND THAT I HAVE BEEN HIRED AT THE WILL OF THE EMPLOYER AND MY EMPLOYMENT MAY BE TERMINATED AT ANY TIME, WITH OR WITHOUT REASON AND WITH OR WITHOUT NOTICE.',
        "This application for employment will remain active for a limited time. Ask the organization's representatives for details. In order to be considered for employment, additional information will be required." ] },
      { name: 'signature', label: 'Signature', required: true, showLabel: true, placeholder: 'Sign Here' },
    ],
  },
} satisfies Record<string, FormDef>;
