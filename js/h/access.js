// Allow the invited player by their stable profile ID, independently of admin permissions.
const INVITED_PLAYER = '8720abad-3660-4734-b8ee-1d7adc707aa1';

export const canEnterHomestead = me => !!me?.user?.id &&
  (me.profile?.role === 'admin' || me.user.id === INVITED_PLAYER);

export const homesteadSavePrefix = me =>
  me?.user?.id && me.profile?.role !== 'admin' ? `homestead:${me.user.id}:` : '';
