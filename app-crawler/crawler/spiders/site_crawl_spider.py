from datetime import datetime
import sys
import os
from urllib.parse import urlparse
import scrapy
from scrapy.spiders import CrawlSpider, Rule
from scrapy.linkextractors import LinkExtractor
from main import on_after_complete, CRAWLS_PATH


# How to run
# scrapy crawl myspider -a filename=file-to-save-urls.txt -a url=base-url-to-crawl [-a level=aa]


class MySpider(CrawlSpider):
    name = 'myspider'

    def get_domain(self, url):
        # Hostname only: no scheme, port, path or leading "www."
        hostname = urlparse(url).hostname or ''
        return hostname[4:] if hostname.startswith('www.') else hostname

    def __init__(self, *a, **kw):
        super().__init__(*a, **kw)
        self.time_stamp = datetime.utcnow().isoformat().replace(':', '-')
        self.folder_name = self.filename
        self.file_name = self.filename
        self.folder_path = os.path.join(CRAWLS_PATH, self.folder_name)
        self.start_urls = [self.url]
        # WCAG level for the scanner; passed through untouched (default aa)
        self.level = getattr(self, 'level', 'aa')

        # Check and create folder where the crawl file will be written
        if not os.path.exists(self.folder_path):
            os.makedirs(self.folder_path)

        MySpider.allowed_domain = self.get_domain(self.url)
        MySpider.rules = (
            Rule(LinkExtractor(allow_domains=MySpider.allowed_domain),
                 follow=True, callback='parse_item'),
        )

        super()._compile_rules()

    def parse_item(self, response):
        url = response.url
        filename = ''.join([self.file_name,'_',self.time_stamp,'.txt'])
        if(MySpider.allowed_domain in url):
            with open(self.folder_path + '/' + filename, 'a') as f:
                f.write(url + '\n')

    # CrawlSpider doesn't pass the start url to rule callbacks, so record it too
    def parse_start_url(self, response, **kwargs):
        return self.parse_item(response)

    # After crawling completes
    def closed(self, reason):
        filename = ''.join([self.file_name,'_',self.time_stamp,'.txt'])
        on_after_complete(self.folder_path + '/' + filename, self.file_name, self.url, self.level)

