import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { UpdateGymProfileDto } from './update-gym-profile.dto';

const errors = (body: object) =>
  validateSync(plainToInstance(UpdateGymProfileDto, body), { whitelist: true, forbidNonWhitelisted: true }).map(
    (e) => e.property,
  );

const url = (length: number) => `https://facebook.com/${'a'.repeat(length - 'https://facebook.com/'.length)}`;

describe('UpdateGymProfileDto limits', () => {
  it('accepts URLs up to 500 characters', () => {
    expect(errors({ facebookUrl: url(500), instagramUrl: url(500), logoUrl: url(500), coverPhotoUrl: url(500) })).toEqual([]);
  });

  it('refuses longer URLs, description and phone', () => {
    expect(errors({ facebookUrl: url(600) })).toEqual(['facebookUrl']);
    expect(errors({ instagramUrl: url(501) })).toEqual(['instagramUrl']);
    expect(errors({ description: 'd'.repeat(2001) })).toEqual(['description']);
    expect(errors({ contactPhone: '1'.repeat(21) })).toEqual(['contactPhone']);
  });

  it('accepts a phone number and refuses letters', () => {
    expect(errors({ contactPhone: '+63 2 8123-4567' })).toEqual([]);
    expect(errors({ contactPhone: 'call us' })).toEqual(['contactPhone']);
  });

  it('accepts only http(s) links with a scheme', () => {
    expect(errors({ facebookUrl: 'http://facebook.com/devgym' })).toEqual([]);
    expect(errors({ facebookUrl: 'facebook.com/devgym' })).toEqual(['facebookUrl']);
    expect(errors({ instagramUrl: 'ftp://instagram.com/devgym' })).toEqual(['instagramUrl']);
    expect(errors({ logoUrl: 'javascript:x@example.com' })).toEqual(['logoUrl']);
  });

  it('takes null to clear a text field', () => {
    const cleared = {
      description: null,
      logoUrl: null,
      coverPhotoUrl: null,
      contactEmail: null,
      contactPhone: null,
      facebookUrl: null,
      instagramUrl: null,
    };
    expect(errors(cleared)).toEqual([]);
    expect(plainToInstance(UpdateGymProfileDto, cleared)).toMatchObject(cleared);
  });

  it('refuses null colours, which cannot be cleared, but leaves missing ones alone', () => {
    expect(errors({ primaryColor: null })).toEqual(['primaryColor']);
    expect(errors({ secondaryColor: null, accentColor: null })).toEqual(['secondaryColor', 'accentColor']);
    expect(errors({ description: 'Open 24/7' })).toEqual([]);
  });

  it('still refuses an empty link: clearing is null, not an empty string', () => {
    expect(errors({ facebookUrl: '' })).toEqual(['facebookUrl']);
  });
});
