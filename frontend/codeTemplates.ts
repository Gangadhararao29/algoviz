import { JS_TEMPLATES } from './templates/jsTemplates';
import { CSHARP_TEMPLATES } from './templates/csharpTemplates';

export interface CodeTemplate {
  name: string;
  category: string;
  description: string;
  language: string;
  tags?: string[];
  code: string;
}

export { JS_TEMPLATES, CSHARP_TEMPLATES };
