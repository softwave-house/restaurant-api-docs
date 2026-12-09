
(() => {
  const root = document.documentElement;
  const saved = localStorage.getItem('softwave-theme');
  if (saved) root.dataset.theme = saved;
  const themeToggle = document.querySelector('[data-theme-toggle]');
  const updateThemeToggle = () => {
    const isDark = root.dataset.theme === 'dark';
    themeToggle?.setAttribute('aria-label', `Switch to ${isDark ? 'light' : 'dark'} theme`);
    themeToggle?.setAttribute('aria-pressed', String(isDark));
  };
  updateThemeToggle();
  themeToggle?.addEventListener('click', () => {
    const theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    root.dataset.theme = theme;
    localStorage.setItem('softwave-theme', theme);
    updateThemeToggle();
  });
  const envSwitchers = [...document.querySelectorAll('[data-env-switcher]')];
  const setEnvironmentMenu = (switcher, open) => {
    const trigger = switcher.querySelector('[data-env-trigger]');
    const menu = switcher.querySelector('[data-env-menu]');
    switcher.dataset.open = String(open);
    trigger.setAttribute('aria-expanded', String(open));
    menu.hidden = !open;
  };
  const focusEnvironmentOption = (switcher, index) => {
    const options = [...switcher.querySelectorAll('[data-env-option]')];
    options[(index + options.length) % options.length]?.focus();
  };
  envSwitchers.forEach((switcher) => {
    const trigger = switcher.querySelector('[data-env-trigger]');
    const menu = switcher.querySelector('[data-env-menu]');
    const options = [...switcher.querySelectorAll('[data-env-option]')];
    trigger.addEventListener('click', () => setEnvironmentMenu(switcher, switcher.dataset.open !== 'true'));
    trigger.addEventListener('keydown', (event) => {
      if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
      event.preventDefault();
      setEnvironmentMenu(switcher, true);
      const selectedIndex = options.findIndex((option) => option.getAttribute('aria-selected') === 'true');
      focusEnvironmentOption(switcher, selectedIndex < 0 ? 0 : selectedIndex);
    });
    menu.addEventListener('keydown', (event) => {
      const currentIndex = options.indexOf(document.activeElement);
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        focusEnvironmentOption(switcher, currentIndex + (event.key === 'ArrowDown' ? 1 : -1));
      } else if (event.key === 'Home' || event.key === 'End') {
        event.preventDefault();
        focusEnvironmentOption(switcher, event.key === 'Home' ? 0 : options.length - 1);
      } else if (event.key === 'Escape') {
        event.preventDefault();
        setEnvironmentMenu(switcher, false);
        trigger.focus();
      }
    });
    menu.addEventListener('click', (event) => {
      const option = event.target.closest('[data-env-option]');
      if (!option) return;
      setEnvironmentMenu(switcher, false);
      if (option.getAttribute('aria-selected') !== 'true') window.location.href = option.dataset.envHref;
    });
    switcher.addEventListener('focusout', (event) => {
      if (!switcher.contains(event.relatedTarget)) setEnvironmentMenu(switcher, false);
    });
  });
  const navGroups = [...document.querySelectorAll('#nav .nav-group')];
  const operationsNav = navGroups.find((group) => group.querySelector('.nav-group-title')?.textContent.trim() === 'Operations');
  const typesNav = navGroups.find((group) => group.querySelector('.nav-group-title')?.textContent.trim() === 'Types');
  const addNavCount = (element, count) => {
    if (!element) return;
    const badge = document.createElement('span');
    badge.className = 'api-nav-count';
    badge.textContent = String(count);
    element.append(badge);
  };
  const operationLinks = [...(operationsNav?.querySelectorAll('.nav-group-section-items a') ?? [])];
  const typeLinks = [...(typesNav?.querySelectorAll('a[href^="#definition-"]') ?? [])];
  addNavCount(operationsNav?.querySelector('.nav-group-title'), operationLinks.length);
  addNavCount(typesNav?.querySelector('.nav-group-title'), typeLinks.length);
  operationsNav?.querySelectorAll('.nav-group-section').forEach((section) => {
    const title = section.querySelector('.nav-group-section-title');
    addNavCount(title, section.querySelectorAll('.nav-group-section-items a').length);
  });
  const operationLabels = { query: 'Query', mutation: 'Mutation', subscription: 'Subscription' };
  document.querySelectorAll('#docs .operation').forEach((operation) => {
    const className = [...operation.classList].find((name) => name.startsWith('operation-'));
    const kind = className?.slice('operation-'.length);
    const heading = operation.querySelector('.operation-heading');
    if (!operationLabels[kind] || !heading) return;
    operation.dataset.operationKind = kind;
    heading.dataset.operationKind = kind;
    const badge = document.createElement('span');
    badge.className = 'api-kind-badge';
    badge.textContent = operationLabels[kind];
    heading.append(badge);
  });
  const typeMetadata = {
    object: { label: 'Object', plural: 'Objects' },
    'input-object': { label: 'Input', plural: 'Inputs' },
    enum: { label: 'Enum', plural: 'Enums' },
    scalar: { label: 'Scalar', plural: 'Scalars' },
    union: { label: 'Union', plural: 'Unions' },
    interface: { label: 'Interface', plural: 'Interfaces' },
    other: { label: 'Other', plural: 'Other' },
  };
  const typeCounts = new Map();
  typeLinks.forEach((link) => {
    const definition = document.getElementById(link.getAttribute('href').slice(1));
    const className = [...(definition?.classList ?? [])].find((name) => name.startsWith('definition-') && name !== 'definition');
    const kind = className?.slice('definition-'.length) ?? 'other';
    const normalizedKind = typeMetadata[kind] ? kind : 'other';
    const metadata = typeMetadata[normalizedKind];
    const item = link.closest('li');
    if (item) item.dataset.typeKind = normalizedKind;
    if (!definition) return;
    definition.dataset.typeKind = normalizedKind;
    const heading = definition.querySelector('.definition-heading');
    if (heading) {
      heading.dataset.typeKind = normalizedKind;
      const badge = document.createElement('span');
      badge.className = 'api-kind-badge';
      badge.textContent = metadata.label;
      heading.append(badge);
    }
    typeCounts.set(normalizedKind, (typeCounts.get(normalizedKind) ?? 0) + 1);
  });
  if (typesNav && typeLinks.length) {
    const typeList = typesNav.querySelector('.nav-group-items');
    const filters = document.createElement('div');
    filters.className = 'type-kind-filters';
    filters.setAttribute('role', 'group');
    filters.setAttribute('aria-label', 'Filter types by GraphQL kind');
    if (typeList && !typeList.id) typeList.id = 'api-type-navigation';
    const filterOptions = [
      { kind: 'all', label: 'All', count: typeLinks.length },
      ...Object.entries(typeMetadata)
        .filter(([kind]) => (typeCounts.get(kind) ?? 0) > 0)
        .map(([kind, metadata]) => ({ kind, label: metadata.plural, count: typeCounts.get(kind) })),
    ];
    filterOptions.forEach(({ kind, label, count }, index) => {
      const button = document.createElement('button');
      button.className = 'type-kind-filter';
      button.type = 'button';
      button.dataset.typeKindFilter = kind;
      button.setAttribute('aria-pressed', String(index === 0));
      button.setAttribute('aria-controls', typeList?.id ?? 'api-type-navigation');
      const labelNode = document.createElement('span');
      labelNode.textContent = label;
      const countNode = document.createElement('span');
      countNode.className = 'type-kind-filter-count';
      countNode.textContent = String(count);
      button.append(labelNode, countNode);
      button.addEventListener('click', () => {
        filters.querySelectorAll('.type-kind-filter').forEach((filter) => {
          filter.setAttribute('aria-pressed', String(filter === button));
        });
        typeList?.querySelectorAll('li[data-type-kind]').forEach((item) => {
          item.hidden = kind !== 'all' && item.dataset.typeKind !== kind;
        });
      });
      filters.append(button);
    });
    typeList?.before(filters);
  }
  const nav = document.querySelector('#nav');
  const typeFilters = typesNav?.querySelector('.type-kind-filters');
  const navListAnimations = new WeakMap();
  const prefersReducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const setListHidden = (list, hidden, animate = true) => {
    if (!list) return;
    const previousAnimation = navListAnimations.get(list);
    const wasHidden = list.hidden;
    const startHeight = wasHidden ? 0 : list.getBoundingClientRect().height;
    const startOpacity = wasHidden ? 0 : Number.parseFloat(getComputedStyle(list).opacity);
    previousAnimation?.cancel();
    if (!animate || prefersReducedMotion() || typeof list.animate !== 'function') {
      list.hidden = hidden;
      list.style.removeProperty('overflow');
      return;
    }
    list.hidden = false;
    const endHeight = hidden ? 0 : list.scrollHeight;
    if ((hidden && startHeight === 0) || (!hidden && startHeight === endHeight)) {
      list.hidden = hidden;
      list.style.removeProperty('overflow');
      return;
    }
    list.style.overflow = 'hidden';
    const animation = list.animate([
      { height: startHeight + 'px', opacity: Number.isFinite(startOpacity) ? startOpacity : 1 },
      { height: endHeight + 'px', opacity: hidden ? 0 : 1 },
    ], {
      duration: Math.min(280, Math.max(150, Math.max(startHeight, endHeight) * 0.06)),
      easing: 'cubic-bezier(.22,.68,0,1)',
    });
    navListAnimations.set(list, animation);
    animation.onfinish = () => {
      if (navListAnimations.get(list) !== animation) return;
      list.hidden = hidden;
      list.style.removeProperty('overflow');
      navListAnimations.delete(list);
    };
  };
  const setGroupCollapsed = (group, collapsed, animate = true) => {
    group.dataset.collapsed = String(collapsed);
    const list = group.querySelector(':scope > .nav-group-items');
    const filters = group.querySelector(':scope > .type-kind-filters');
    const toggle = group.querySelector('[data-nav-group-toggle]');
    setListHidden(list, collapsed, animate);
    setListHidden(filters, collapsed, animate);
    toggle?.setAttribute('aria-expanded', String(!collapsed));
    toggle?.setAttribute('aria-label', (collapsed ? 'Expand ' : 'Collapse ') + group.dataset.navLabel);
  };
  const setSectionCollapsed = (section, collapsed, animate = true) => {
    section.dataset.collapsed = String(collapsed);
    const list = section.querySelector(':scope > .nav-group-section-items');
    const toggle = section.querySelector('[data-nav-section-toggle]');
    setListHidden(list, collapsed, animate);
    toggle?.setAttribute('aria-expanded', String(!collapsed));
    toggle?.setAttribute('aria-label', (collapsed ? 'Expand ' : 'Collapse ') + section.querySelector('.nav-group-section-title a')?.textContent.trim());
  };
  navGroups.forEach((group, index) => {
    const title = group.querySelector('.nav-group-title');
    const label = title.firstChild?.textContent.trim() || title.textContent.trim();
    const count = title.querySelector('.api-nav-count');
    const list = group.querySelector(':scope > .nav-group-items');
    if (!list.id) list.id = 'api-nav-group-' + index;
    group.dataset.navLabel = label;
    const toggle = document.createElement('button');
    toggle.className = 'nav-collapse-toggle';
    toggle.type = 'button';
    toggle.dataset.navGroupToggle = '';
    toggle.setAttribute('aria-controls', list.id);
    const labelNode = document.createElement('span');
    labelNode.className = 'nav-collapse-label';
    labelNode.textContent = label;
    const icon = document.createElement('span');
    icon.className = 'nav-collapse-icon';
    icon.setAttribute('aria-hidden', 'true');
    toggle.append(labelNode);
    if (count) toggle.append(count);
    toggle.append(icon);
    title.replaceChildren(toggle);
    toggle.addEventListener('click', () => setGroupCollapsed(group, group.dataset.collapsed !== 'true'));
    setGroupCollapsed(group, group.dataset.navLabel !== 'Introduction', false);
  });
  operationsNav?.querySelectorAll('.nav-group-section').forEach((section, index) => {
    const title = section.querySelector('.nav-group-section-title');
    const list = section.querySelector(':scope > .nav-group-section-items');
    const count = title.querySelector('.api-nav-count');
    if (!list.id) list.id = 'api-nav-section-' + index;
    const toggle = document.createElement('button');
    toggle.className = 'nav-section-toggle';
    toggle.type = 'button';
    toggle.dataset.navSectionToggle = '';
    toggle.setAttribute('aria-controls', list.id);
    toggle.setAttribute('aria-expanded', 'false');
    toggle.setAttribute('aria-label', 'Expand ' + title.querySelector('a')?.textContent.trim());
    const icon = document.createElement('span');
    icon.className = 'nav-collapse-icon';
    icon.setAttribute('aria-hidden', 'true');
    title.append(toggle);
    toggle.append(icon);
    toggle.addEventListener('click', () => setSectionCollapsed(section, section.dataset.collapsed !== 'true'));
    setSectionCollapsed(section, true, false);
  });
  const searchControl = document.createElement('div');
  searchControl.className = 'api-nav-search';
  const searchInput = document.createElement('input');
  searchInput.type = 'search';
  searchInput.placeholder = 'Search operations and types';
  searchInput.setAttribute('aria-label', 'Search API operations and types');
  searchInput.setAttribute('aria-controls', 'nav');
  const searchStatus = document.createElement('div');
  searchStatus.className = 'api-nav-search-status';
  searchStatus.setAttribute('role', 'status');
  searchControl.append(searchInput, searchStatus);
  if (nav) nav.insertBefore(searchControl, nav.firstChild);
  const resetTypeFilter = () => {
    const allFilter = typeFilters?.querySelector('[data-type-kind-filter="all"]');
    if (allFilter?.getAttribute('aria-pressed') !== 'true') allFilter?.click();
  };
  let lastExpandedSection = null;
  let hasUserScrolled = window.scrollY > 0 || Boolean(location.hash);
  searchInput.addEventListener('input', () => {
    const query = searchInput.value.trim().toLocaleLowerCase();
    if (!query) {
      navGroups.forEach((group) => {
        group.querySelectorAll('.nav-group-items li').forEach((item) => { item.hidden = false; });
        group.querySelectorAll('.nav-group-section').forEach((section) => {
          section.hidden = false;
          setSectionCollapsed(section, true);
        });
        setGroupCollapsed(group, group.dataset.navLabel !== 'Introduction');
      });
      if (typeFilters) typeFilters.hidden = true;
      resetTypeFilter();
      searchStatus.textContent = '';
      lastExpandedSection = null;
      if (hasUserScrolled) requestAnimationFrame(applyCurrentSection);
      return;
    }
    resetTypeFilter();
    if (typeFilters) typeFilters.hidden = true;
    let totalMatches = 0;
    navGroups.forEach((group) => {
      let groupMatches = 0;
      if (group === operationsNav) {
        group.querySelectorAll('.nav-group-section').forEach((section) => {
          let sectionMatches = 0;
          section.hidden = false;
          section.querySelectorAll('.nav-group-section-items > li').forEach((item) => {
            const matches = item.querySelector('a')?.textContent.toLocaleLowerCase().includes(query) ?? false;
            item.hidden = !matches;
            if (matches) sectionMatches += 1;
          });
          section.hidden = sectionMatches === 0;
          setSectionCollapsed(section, sectionMatches === 0);
          groupMatches += sectionMatches;
        });
      } else {
        group.querySelectorAll(':scope > .nav-group-items > li').forEach((item) => {
          const matches = item.querySelector('a')?.textContent.toLocaleLowerCase().includes(query) ?? false;
          item.hidden = !matches;
          if (matches) groupMatches += 1;
        });
      }
      totalMatches += groupMatches;
      setGroupCollapsed(group, groupMatches === 0);
      if (group === typesNav && typeFilters) typeFilters.hidden = true;
    });
    searchStatus.textContent = totalMatches ? totalMatches + ' matching entries' : 'No matching operations or types';
  });
  searchInput.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && searchInput.value) {
      searchInput.value = '';
      searchInput.dispatchEvent(new Event('input'));
    }
  });
  const navLinkByHref = new Map(nav ? [...nav.querySelectorAll('a[href^="#"]')].map((link) => [link.getAttribute('href'), link]) : []);
  const contentSections = nav ? [...document.querySelectorAll('#introduction, #docs .operation, #docs .definition')] : [];
  const expandForSection = (section) => {
    if (searchInput.value.trim()) return;
    const link = navLinkByHref.get('#' + section.id);
    if (!link) return;
    const group = link.closest('.nav-group');
    const sectionGroup = link.closest('.nav-group-section');
    const typeItem = link.closest('li');
    if (lastExpandedSection === section) return;
    lastExpandedSection = section;
    navGroups.forEach((candidate) => setGroupCollapsed(candidate, candidate !== group));
    operationsNav?.querySelectorAll('.nav-group-section').forEach((candidate) => {
      setSectionCollapsed(candidate, candidate !== sectionGroup);
    });
    if (group === typesNav) {
      const typeVisible = !typeItem?.hidden
        && typeFilters?.querySelector('[aria-pressed="true"]')?.dataset.typeKindFilter === 'all';
      if (!typeVisible) resetTypeFilter();
    }
    nav.querySelectorAll('a.api-nav-selected').forEach((candidate) => candidate.classList.remove('api-nav-selected'));
    link.classList.add('api-nav-selected');
  };
  const visibleSections = new Set();
  const applyCurrentSection = () => {
    if (!hasUserScrolled || searchInput.value.trim()) return;
    const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;
    const activeSection = atBottom
      ? contentSections[contentSections.length - 1]
      : [...visibleSections].sort((left, right) => left.getBoundingClientRect().top - right.getBoundingClientRect().top)[0];
    if (activeSection) expandForSection(activeSection);
  };
  if ('IntersectionObserver' in window && contentSections.length) {
    const activeSectionObserver = new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) visibleSections.add(entry.target);
        else visibleSections.delete(entry.target);
      });
      applyCurrentSection();
    }, { rootMargin: '-145px 0px -72% 0px', threshold: 0 });
    contentSections.forEach((section) => activeSectionObserver.observe(section));
    window.addEventListener('scroll', () => {
      hasUserScrolled = true;
      applyCurrentSection();
    }, { passive: true });
    window.addEventListener('hashchange', () => {
      hasUserScrolled = true;
      applyCurrentSection();
    });
  }
  const menuToggle = document.querySelector('[data-menu-toggle]');
  const navLinks = document.querySelector('[data-nav-links]');
  menuToggle?.addEventListener('click', () => {
    const isOpen = navLinks?.classList.toggle('open') ?? false;
    menuToggle.setAttribute('aria-expanded', String(isOpen));
  });
  document.addEventListener('click', (event) => {
    if (navLinks?.classList.contains('open') && !navLinks.contains(event.target) && !menuToggle?.contains(event.target)) {
      navLinks.classList.remove('open');
      menuToggle?.setAttribute('aria-expanded', 'false');
    }
    envSwitchers.forEach((switcher) => {
      if (!switcher.contains(event.target)) setEnvironmentMenu(switcher, false);
    });
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      navLinks?.classList.remove('open');
      menuToggle?.setAttribute('aria-expanded', 'false');
      envSwitchers.forEach((switcher) => {
        if (switcher.dataset.open === 'true') {
          setEnvironmentMenu(switcher, false);
          switcher.querySelector('[data-env-trigger]').focus();
        }
      });
    }
  });
  const motionTargets = document.querySelectorAll('.section-heading, .quick-card, .code-example, .entry, .card, .page-content > h2');
  if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches && 'IntersectionObserver' in window) {
    root.classList.add('motion-ready');
    const observer = new IntersectionObserver((entries, currentObserver) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          currentObserver.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -40px 0px', threshold: 0.08 });
    motionTargets.forEach((target, index) => {
      target.classList.add('reveal');
      if (target.matches('.quick-card')) target.style.setProperty('--reveal-delay', `${(index % 5) * 55}ms`);
      observer.observe(target);
    });
  }
})();
