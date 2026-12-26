import { Pipe, type PipeTransform } from '@angular/core';
import { Marked } from 'marked';

const marked = new Marked({
  gfm: true,
  breaks: true,
  renderer: {
    html: ({ text }) => text.replaceAll('<', '&lt;'),
    image: ({ text }) => text.replaceAll('<', '&lt;'),
    link({ href, tokens }) {
      const label = this.parser.parseInline(tokens);
      return /^https?:\/\//i.test(href)
        ? `<a href="${href.replaceAll('"', '%22')}" target="_blank">${label}</a>`
        : label;
    },
  },
});

@Pipe({ name: 'markdown' })
export class MarkdownPipe implements PipeTransform {
  transform(text: string): string {
    return marked.parse(text, { async: false });
  }
}
